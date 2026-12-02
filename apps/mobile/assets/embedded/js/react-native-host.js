/* Application-owned React Native transport around the unchanged source reader bridge. */
(function installSlaxReaderHost(configuration) {
    'use strict';
    var active = true;
    var requestFrame = null;
    var observer = null;
    var latestTouchClientY = null;
    var listeners = [];
    var previousHeight = -1;
    var initializedUserId = null;
    var contextualManager = null;
    var commandResults = new Map();
    function result(request, status, value) {
        return JSON.stringify({pageId: configuration.pageId, requestId: request.requestId, status: status, value: value === undefined ? null : value});
    }
    function complete(request, value) {
        if (!value || typeof value.then !== 'function') return result(request, 'fulfilled', value);
        var entry = {value: null, timer: null};
        commandResults.set(request.requestId, entry);
        entry.timer = setTimeout(function() { commandResults.delete(request.requestId); }, 10000);
        Promise.resolve(value).then(function(value) {
            if (active && commandResults.get(request.requestId) === entry) {
                try { entry.value = result(request, 'fulfilled', value); }
                catch (_) { entry.value = result(request, 'rejected'); }
            }
        }, function() {
            if (active && commandResults.get(request.requestId) === entry) entry.value = result(request, 'rejected');
        });
        return result(request, 'pending');
    }
    var inputSoon = null, inputAfterSelection = null, inputStart = null;
    var inputState = { sequence: 0, touchStarts: 0, touchEnds: 0, touchCancels: 0, clicks: 0, selectionChanges: 0,
        bubbleTouchStarts: 0, bubbleTouchEnds: 0, bubbleTouchCancels: 0,
        sourceMarkClicks: 0, sourceSelections: 0, sourceDeselections: 0, sourceErrors: 0,
        lastDomEventCode: 0, lastSourceEventCode: 0, lastTouchCount: 0, lastTouchHadStart: false, lastTouchRangePresent: false, lastTouchRangeCollapsed: null,
        lastTouchMovedX: null, lastTouchMovedY: null, lastTargetClosestMark: false, lastHitClosestMark: false,
        lastMarkInfoPresent: false, lastMarkCommentCount: 0 };
    function inputCount(value) { return Math.min(Math.max(value, 0), 1000000); }
    function inputCode(type) { return ['markClicked', 'textSelected', 'textDeselected', 'markItemInfosChanged', 'tap', 'selectionError'].indexOf(type) + 1; }
    function inputSnapshot() {
        var bridge = window.SlaxWebViewBridge, monitor = bridge && bridge.selectionMonitor;
        var selection = window.getSelection(), range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
        return Object.assign({}, inputState, {
            monitorPresent: Boolean(monitor), monitoring: Boolean(monitor && monitor.isMonitoring),
            pointerDown: Boolean(monitor && monitor.isPointerDown), pendingSelection: Boolean(monitor && monitor.hasPendingSelection),
            selectionTimerActive: Boolean(monitor && monitor.selectionChangeTimeout),
            lastSelectionTextLength: inputCount(monitor ? monitor.lastSelectionText.length : 0),
            rangePresent: Boolean(range), rangeCollapsed: range ? range.collapsed : null,
            rangeInsideMonitor: Boolean(monitor && range && monitor.container.contains(range.commonAncestorContainer)),
            rangeSuppressed: Boolean(monitor && range && monitor.isSuppressedSelection(range)),
        });
    }
    function scheduleInput(afterSelection) {
        if (configuration.observeInput !== true || !active) return;
        var emit = function() {
            if (!active) return;
            try { post({type: 'inputObservation', snapshot: inputSnapshot()}); } catch (_) {}
        };
        if (inputSoon === null) inputSoon = setTimeout(function() { inputSoon = null; emit(); }, 0);
        if (afterSelection) {
            if (inputAfterSelection !== null) clearTimeout(inputAfterSelection);
            inputAfterSelection = setTimeout(function() { inputAfterSelection = null; emit(); }, 350);
        }
    }
    function observeInputEvent(event, key, code) {
        // Read-only capture precedes the unchanged source listeners. Deferred
        // snapshots show their resulting guards; never dispatch/process a range.
        try {
            inputState.sequence = inputCount(inputState.sequence + 1);
            inputState[key] = inputCount(inputState[key] + 1);
            inputState.lastDomEventCode = code;
            if (code <= 3) {
                var touches = code === 1 ? event.touches : event.changedTouches;
                var touch = touches && touches[0];
                inputState.lastTouchCount = inputCount(touches ? touches.length : 0);
                var selection = window.getSelection(), range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
                inputState.lastTouchRangePresent = Boolean(range);
                inputState.lastTouchRangeCollapsed = range ? range.collapsed : null;
                if (code === 1) inputStart = touches && touches.length === 1 ? {x: touch.clientX, y: touch.clientY} : null;
                inputState.lastTouchHadStart = Boolean(inputStart);
                inputState.lastTouchMovedX = touch && inputStart ? inputCount(Math.abs(touch.clientX - inputStart.x)) : null;
                inputState.lastTouchMovedY = touch && inputStart ? inputCount(Math.abs(touch.clientY - inputStart.y)) : null;
                var mark = event.target && typeof event.target.closest === 'function' ? event.target.closest('slax-mark') : null;
                var hit = touch && typeof document.elementFromPoint === 'function' ? document.elementFromPoint(touch.clientX, touch.clientY) : null;
                var hitMark = hit && typeof hit.closest === 'function' ? hit.closest('slax-mark') : null;
                var manager = window.SlaxWebViewBridge && window.SlaxWebViewBridge.markManager;
                var info = mark && manager ? manager.getMarkItemInfoByUuid(mark.dataset.uuid) : null;
                inputState.lastTargetClosestMark = Boolean(mark);
                inputState.lastHitClosestMark = Boolean(mark && hitMark && mark.dataset.uuid === hitMark.dataset.uuid);
                inputState.lastMarkInfoPresent = Boolean(info);
                inputState.lastMarkCommentCount = inputCount(info ? info.comments.length : 0);
                if (code !== 1) inputStart = null;
            }
            scheduleInput(code === 5);
        } catch (_) { /* Diagnostics cannot interrupt native touch dispatch. */ }
    }

    function post(payload) {
        if (!active || window.top !== window || !window.ReactNativeWebView) return;
        if (payload.type === 'textSelected') {
            var selection = window.getSelection();
            var range = selection && selection.rangeCount ? selection.getRangeAt(0) : null;
            var rect = range && range.getBoundingClientRect();
            payload.selectionGeometry = {
                touchClientY: latestTouchClientY,
                top: rect ? rect.top : null,
                bottom: rect ? rect.bottom : null,
            };
        }
        window.ReactNativeWebView.postMessage(JSON.stringify({
            channel: 'slax-reader',
            pageId: configuration.pageId,
            payload: payload,
        }));
        if (configuration.observeInput === true && payload.type !== 'inputObservation') {
            var code = inputCode(payload.type);
            if (code) {
                inputState.lastSourceEventCode = code;
                var key = {1: 'sourceMarkClicks', 2: 'sourceSelections', 3: 'sourceDeselections', 6: 'sourceErrors'}[code];
                if (key) inputState[key] = inputCount(inputState[key] + 1);
                scheduleInput(false);
            }
        }
    }

    // The original bridge deliberately branches by platform. Keep that behavior.
    if (configuration.platform === 'android') {
        window.NativeBridge = { postMessage: function(message) { post(JSON.parse(message)); } };
    } else {
        // WKWebView exposes readonly native namespaces. Initialize only a missing
        // browser-test namespace. Actual iOS NativeBridge is registered before
        // WKWebView construction; do not rely on JS writes into its native getter.
        if (!window.webkit) window.webkit = { messageHandlers: {
            NativeBridge: { postMessage: function(message) { post(JSON.parse(message)); } },
        } };
    }

    function listen(target, event, handler, options) {
        target.addEventListener(event, handler, options);
        listeners.push(function() { target.removeEventListener(event, handler, options); });
    }
    function height() {
        var body = document.body;
        var bodyHeight = body ? Math.max(body.scrollHeight, body.offsetHeight) : 0;
        // Android sizes the WebView to the document, so the previous viewport is not a minimum content height.
        return configuration.platform === 'android' ? bodyHeight : Math.max(bodyHeight, document.documentElement.scrollHeight);
    }
    function measure() {
        requestFrame = null;
        if (!active) return;
        var contentHeight = height();
        if (contentHeight !== previousHeight) {
            previousHeight = contentHeight;
            post({ type: 'contentHeight', height: contentHeight });
        }
    }
    function scheduleMeasure() {
        if (requestFrame === null && active) requestFrame = window.requestAnimationFrame(measure);
    }
    // A failed article image stays in place as a tappable placeholder instead of disappearing. The source bridge
    // hides it from its own element-level onerror with an inline display:none, which the !important rule below
    // overrides; the bridge restores its own display state when a retry loads. The image element itself shows the placeholder, so no node is added
    // and stored highlight paths keep resolving. A retry changes only the fragment, which the native transport
    // ignores, so the same signed proxy request is issued again.
    var failedClass = 'slax-image-failed', retryingClass = 'slax-image-retrying';
    var reportedImageErrors = new Set(), retryCounts = new WeakMap();
    function retryLabel() { return configuration.locale === 'zh' ? '点击重试' : 'Tap to retry'; }
    function imageTransport(source) { return /^(slaxstatics?|https?):\/\//i.test(source || ''); }
    function withoutRetry(source) { return String(source || '').replace(/#slax-retry-\d+$/, ''); }
    function placeholderImage() {
        var text = retryLabel().replace(/[&<>"']/g, function(character) { return '&#' + character.charCodeAt(0) + ';'; });
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="140" viewBox="0 0 320 140">' +
            '<rect width="320" height="140" fill="#F5F5F3"/>' +
            '<g fill="none" stroke="#999999" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(144 32)">' +
            '<rect x="1" y="1" width="30" height="26" rx="3"/><path d="M1 21l8-8 6 6 4-4 12 12"/><circle cx="22" cy="9" r="3"/><path d="M4 31L28 -3"/></g>' +
            '<text x="160" y="98" text-anchor="middle" font-family="-apple-system,Roboto,sans-serif" font-size="15" fill="#999999">' + text + '</text></svg>';
        return 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
    }
    function installImageRecovery() {
        if (typeof document.createElement !== 'function') return;
        var style = document.createElement('style');
        style.textContent =
            'img.' + failedClass + ',img.' + retryingClass + '{display:block!important;width:100%!important;max-width:100%!important;height:auto!important;' +
            'min-height:120px!important;aspect-ratio:16/7;object-fit:contain!important;background:#F5F5F3!important;border-radius:4px;' +
            'animation:none!important;cursor:pointer;-webkit-tap-highlight-color:transparent}' +
            'img.' + failedClass + '{content:' + placeholderImage() + '}' +
            'img.' + retryingClass + '{content:none;opacity:.6;background:linear-gradient(135deg,#f5f5f3 0%,rgba(153,153,153,.31) 100%)!important;background-size:400% 400%!important;animation:imageLoading 3s ease infinite!important}';
        (document.head || document.documentElement).appendChild(style);
        listen(document, 'error', function(event) {
            var image = event.target;
            if (!active || !image || image.tagName !== 'IMG') return;
            var source = image.getAttribute('src') || '';
            if (!imageTransport(source)) return;
            image.classList.remove(retryingClass);
            image.classList.add(failedClass);
            image.setAttribute('role', 'button');
            image.setAttribute('aria-label', retryLabel());
            var original = withoutRetry(source);
            if (!reportedImageErrors.has(original)) { reportedImageErrors.add(original); post({ type: 'imageError', src: original }); }
        }, true);
        listen(document, 'load', function(event) {
            var image = event.target;
            if (!image || image.tagName !== 'IMG' || !(image.classList.contains(failedClass) || image.classList.contains(retryingClass))) return;
            image.classList.remove(failedClass, retryingClass);
            if (image.getAttribute('role') === 'button') image.removeAttribute('role');
            if (image.getAttribute('aria-label') === retryLabel()) image.removeAttribute('aria-label');
        }, true);
        listen(document, 'click', function(event) {
            var image = event.target && typeof event.target.closest === 'function' ? event.target.closest('img') : null;
            if (!image || !(image.classList.contains(failedClass) || image.classList.contains(retryingClass))) return;
            event.preventDefault(); event.stopImmediatePropagation();
            if (!image.classList.contains(failedClass)) return;
            var attempt = (retryCounts.get(image) || 0) + 1;
            retryCounts.set(image, attempt);
            image.classList.remove(failedClass);
            image.classList.add(retryingClass);
            image.setAttribute('src', withoutRetry(image.getAttribute('src')) + '#slax-retry-' + attempt);
        }, true);
    }
    function applyAppearance(prose, appearance) {
        if (appearance.size === 'standard') prose.removeAttribute('data-reader-size');
        else prose.setAttribute('data-reader-size', appearance.size);
        if (appearance.typeface === 'original') prose.removeAttribute('data-reader-typeface');
        else prose.setAttribute('data-reader-typeface', appearance.typeface);
    }
    function changeAppearance(argument) {
        var prose = document.body.firstElementChild;
        var android = configuration.platform === 'android';
        var viewportTop = android ? argument.documentTop : window.scrollY;
        var point = android ? viewportTop : window.innerHeight / 4;
        var anchor, before, fraction;
        if (viewportTop > 0) {
            var blocks = prose.querySelectorAll('p, li, h1, h2, h3, h4, h5, h6, pre, blockquote, figure, td, div:not(:has(div, p, ul, ol, table, figure))');
            for (var i = 0; i < blocks.length; i++) {
                var rect = blocks[i].getBoundingClientRect();
                if (rect.height > 0 && rect.bottom > point) {
                    anchor = blocks[i];
                    before = rect;
                    fraction = Math.max(0, Math.min(1, (point - before.top) / before.height));
                    break;
                }
            }
        }
        applyAppearance(prose, argument.appearance);
        if (!anchor) return null;
        var after = anchor.getBoundingClientRect();
        var delta = after.top - before.top + (after.height - before.height) * fraction;
        if (android) return {delta: delta, height: height()};
        // A forced geometry read above has already applied the new line breaks.
        if (Math.abs(delta) >= 1) window.scrollTo({top: window.scrollY + delta, behavior: 'instant'});
        return null;
    }
    function begin() {
        if (!active) return;
        if (configuration.observeInput === true) {
            [['touchstart', 'touchStarts', 1], ['touchend', 'touchEnds', 2], ['touchcancel', 'touchCancels', 3],
                ['click', 'clicks', 4], ['selectionchange', 'selectionChanges', 5]].forEach(function(binding) {
                listen(document, binding[0], function(event) { observeInputEvent(event, binding[1], binding[2]); }, {capture: true, passive: true});
            });
            [['touchstart', 'bubbleTouchStarts'], ['touchend', 'bubbleTouchEnds'], ['touchcancel', 'bubbleTouchCancels']].forEach(function(binding) {
                listen(document, binding[0], function() {
                    inputState[binding[1]] = inputCount(inputState[binding[1]] + 1);
                    scheduleInput(false);
                }, {passive: true});
            });
            scheduleInput(false);
        }
        // Source BackgroundDomain rewrites only image transports before WebView loading.
        // Do this in place: retain the document nodes used by historical CSS-path marks.
        if (configuration.rewriteImageTransports !== false) document.querySelectorAll('img').forEach(function(image) {
            var source = image.getAttribute('src') || '';
            if (/^https:\/\//i.test(source)) image.setAttribute('src', source.replace(/^https:\/\//i, 'slaxstatics://'));
            else if (/^http:\/\//i.test(source)) image.setAttribute('src', source.replace(/^http:\/\//i, 'slaxstatic://'));
        });
        installImageRecovery();
        if (configuration.appearance) applyAppearance(document.body.firstElementChild, configuration.appearance);
        scheduleMeasure();
        if (window.ResizeObserver) {
            observer = new ResizeObserver(scheduleMeasure);
            observer.observe(document.body);
        }
        listen(document, 'load', scheduleMeasure, true);
        listen(window, 'resize', scheduleMeasure, { passive: true });
        listen(document, 'touchstart', function(event) {
            if (event.touches.length === 1) latestTouchClientY = event.touches[0].clientY;
        }, { passive: true });
        // A still long press on an article image opens native image actions instead of the gallery or a tap.
        // The system image callout/drag stays disabled; any finger movement, a second finger or a text selection cancels.
        if (typeof document.createElement === 'function') {
            var imageStyle = document.createElement('style');
            imageStyle.textContent = 'img{-webkit-touch-callout:none;-webkit-user-drag:none}';
            (document.head || document.documentElement).appendChild(imageStyle);
        }
        var press = null, pressFired = false;
        function cancelPress() { if (press) { clearTimeout(press.timer); press = null; } }
        function pressImage(target) {
            var image = target && typeof target.closest === 'function' ? target.closest('img') : null;
            if (image && image.classList && (image.classList.contains(failedClass) || image.classList.contains(retryingClass))) return null;
            return image && (image.currentSrc || image.src) ? image : null;
        }
        listen(document, 'touchstart', function(event) {
            cancelPress(); pressFired = false;
            var touch = event.touches[0], image = event.touches.length === 1 ? pressImage(event.target) : null;
            var selection = window.getSelection();
            if (!image || !touch || (selection && !selection.isCollapsed)) return;
            press = { x: touch.clientX, y: touch.clientY, timer: setTimeout(function() {
                press = null;
                if (!active) return;
                pressFired = true;
                var current = window.getSelection();
                if (current && !current.isCollapsed) current.removeAllRanges();
                post({ type: 'imageLongPress', src: image.currentSrc || image.src });
            }, 450) };
        }, { passive: true, capture: true });
        listen(document, 'touchmove', function(event) {
            var touch = event.touches[0];
            if (press && (!touch || event.touches.length > 1 || Math.abs(touch.clientX - press.x) > 10 || Math.abs(touch.clientY - press.y) > 10)) cancelPress();
        }, { passive: true, capture: true });
        listen(document, 'touchcancel', cancelPress, { passive: true, capture: true });
        listen(document, 'contextmenu', function(event) { if (pressImage(event.target)) event.preventDefault(); }, true);
        listen(document, 'click', function(event) {
            if (!pressFired) return;
            pressFired = false;
            event.preventDefault(); event.stopImmediatePropagation();
        }, true);
        var start = null;
        listen(document, 'touchstart', function(event) {
            var touch = event.touches[0];
            start = touch ? { x: touch.clientX, y: touch.clientY } : null;
        }, { passive: true });
        listen(document, 'touchend', function(event) {
            cancelPress();
            var touch = event.changedTouches[0];
            var selection = window.getSelection();
            if (pressFired) { start = null; return; }
            var tapped = event.target && typeof event.target.closest === 'function' ? event.target.closest('img') : null;
            if (tapped && tapped.classList && (tapped.classList.contains(failedClass) || tapped.classList.contains(retryingClass))) { start = null; return; }
            if (touch && start && Math.abs(touch.clientX - start.x) < 10 &&
                Math.abs(touch.clientY - start.y) < 10 && (!selection || selection.isCollapsed)) {
                post({ type: 'tap' });
            }
            start = null;
        }, { passive: true });
    }

    function teardown() {
        if (!active) return;
        commandResults.forEach(function(entry) { clearTimeout(entry.timer); });
        commandResults.clear();
        window.SlaxWebViewBridge && window.SlaxWebViewBridge.clearSelection();
        window.SlaxWebViewBridge && window.SlaxWebViewBridge.destroy();
        if (requestFrame !== null) window.cancelAnimationFrame(requestFrame);
        requestFrame = null;
        if (inputSoon !== null) clearTimeout(inputSoon);
        if (inputAfterSelection !== null) clearTimeout(inputAfterSelection);
        inputSoon = inputAfterSelection = null;
        if (observer) observer.disconnect();
        observer = null;
        listeners.splice(0).forEach(function(remove) { remove(); });
        // Stop the article/player before the native view releases its cached requests.
        document.querySelectorAll('video, audio').forEach(function(media) { media.pause(); });
        document.querySelectorAll('iframe').forEach(function(frame) {
            try {
                var origin = new URL(frame.src).origin;
                if (origin === 'https://www.youtube.com' || origin === 'https://www.youtube-nocookie.com') {
                    frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }), origin);
                }
            } catch (_) {}
        });
        active = false;
    }

    function installContextualRendering(bridge) {
        var manager = bridge.markManager;
        if (!manager || contextualManager === manager) return;
        contextualManager = manager;
        var renderer = manager.renderer;
        var original = renderer.drawMark;
        renderer.drawMark = function(id, paths, isStroke, hasComment, userId) {
            var resolvedPaths = paths;
            var info = manager.getMarkItemInfoByUuid(id);
            // Keep persisted source/group identity intact. Only rendering uses recovered paths.
            if (info && info.approx && info.approx.exact &&
                (!paths.length || !paths.every(function(path) { return renderer.transferNodeInfos(path).length > 0; }))) {
                var range = manager.getRangeFromApprox(info.approx);
                if (range) resolvedPaths = manager.buildPathsFromSelectionInfo(manager.getSelectionInfoFromRange(range));
            }
            return original.call(renderer, id, resolvedPaths, isStroke, hasComment, userId);
        };
    }

    window.__SlaxReaderHost = {
        // Only the real iOS native handler invokes this adapter. Its immutable
        // document identity is checked again before using the normal post path.
        receiveSourceMessage: function(raw, pageId) {
            if (!active || pageId !== configuration.pageId || typeof raw !== 'string' || raw.length > 8 * 1024 * 1024) return false;
            try {
                var payload = JSON.parse(raw);
                if (!payload || typeof payload !== 'object' || Array.isArray(payload) || typeof payload.type !== 'string') return false;
                post(payload);
                return true;
            } catch (_) { return false; }
        },
        execute: function(request) {
            if (!active || window.top !== window || request.pageId !== configuration.pageId) return result(request, 'rejected');
            var value = null;
            try {
                var bridge = window.SlaxWebViewBridge;
                if (!bridge) throw new Error('Reader bridge is not ready');
                switch (request.operation) {
                    case 'initialize':
                        if (initializedUserId !== request.argument.currentUserId || !bridge.selectionMonitor) {
                            bridge.startSelectionMonitoring('body', request.argument.currentUserId);
                            initializedUserId = request.argument.currentUserId;
                        }
                        installContextualRendering(bridge);
                        if (request.argument.infoPack) bridge.receiveInfoPack(JSON.stringify(request.argument.infoPack));
                        break;
                    case 'clearSelection': value = bridge.clearSelection(); break;
                    case 'captureSelection': value = bridge.captureCurrentSelection(); break;
                    case 'drawMarks': value = bridge.drawMarks(JSON.stringify(request.argument)); break;
                    case 'setAppearance': value = changeAppearance(request.argument); break;
                    case 'setNightMode':
                        if (typeof request.argument !== 'boolean') throw new Error('Invalid Reader night mode');
                        document.documentElement.toggleAttribute('data-reader-night', request.argument);
                        break;
                    case 'scrollToAnchor': value = bridge.scrollToAnchor(request.argument); break;
                    case 'scrollTo':
                        window.scrollTo({ top: request.argument.y, behavior: request.argument.animated ? 'smooth' : 'instant' });
                        break;
                    case 'seekYoutube':
                        if (!window.__slaxSeekYoutube) throw new Error('YouTube player is unavailable');
                        value = window.__slaxSeekYoutube(request.argument);
                        break;
                    case 'queryImageUrls':
                        value = Array.from(document.querySelectorAll('img')).map(function(image) { return image.getAttribute('src') || ''; })
                            .filter(function(url) { return url && !url.startsWith('data:'); });
                        break;
                    case 'queryYoutubeTime':
                        value = window.__slaxGetYoutubeTime ? window.__slaxGetYoutubeTime() : -1;
                        break;
                    case 'prepareFixture':
                        if (configuration.controlledFixture !== true) throw new Error('Fixture document commands are disabled');
                        var action = request.argument;
                        if (action.kind === 'selection') {
                            if (!Array.isArray(action.source) || !action.source.length) throw new Error('Fixture selection requires source paths');
                            var nodes = action.source.flatMap(function(path) { return bridge.markManager.renderer.transferNodeInfos(path); });
                            if (!nodes.length || nodes.some(function(info) { return info.type !== 'text'; })) throw new Error('Fixture text range did not resolve');
                            var first = nodes[0], last = nodes[nodes.length - 1];
                            var range = document.createRange(); range.setStart(first.node, first.start); range.setEnd(last.node, last.end);
                            if (typeof action.selectedText === 'string' && range.toString() !== action.selectedText) throw new Error('Fixture selected text does not match the document');
                            window.getSelection().removeAllRanges(); window.getSelection().addRange(range);
                            document.dispatchEvent(new Event('selectionchange'));
                        } else if (action.kind === 'open-comment') {
                            if (!Number.isSafeInteger(action.markId)) throw new Error('Invalid fixture mark id');
                            bridge.clearSelection();
                            var group = bridge.markManager.markItemInfos.find(function(info) {
                                return info.comments.some(function(comment) { return comment.markId === action.markId; });
                            });
                            var mark = group && Array.from(document.querySelectorAll('slax-mark[data-uuid]')).find(function(element) {
                                return element.dataset.uuid === group.id;
                            });
                            if (!mark) throw new Error('Fixture mark did not resolve');
                            var start = new Event('touchstart', {bubbles: true}); Object.defineProperty(start, 'touches', {value: [{clientX: 0, clientY: 0}]});
                            var end = new Event('touchend', {bubbles: true}); Object.defineProperty(end, 'changedTouches', {value: [{clientX: 0, clientY: 0}]});
                            mark.dispatchEvent(start); mark.dispatchEvent(end);
                        } else if (action.kind === 'open-image') {
                            var image = document.getElementById(action.imageId);
                            if (!image || image.tagName !== 'IMG') throw new Error('Fixture image did not resolve');
                            image.click();
                        } else if (action.kind === 'inspect-selection') {
                            // Read-only state for a controlled native rejection. Do
                            // not release a pointer, process a selection or publish it.
                            var monitor = bridge.selectionMonitor;
                            var currentSelection = window.getSelection();
                            var currentRange = currentSelection && currentSelection.rangeCount ? currentSelection.getRangeAt(0) : null;
                            var bounds = currentRange && currentRange.getBoundingClientRect();
                            value = {
                                monitorPresent: Boolean(monitor), monitoring: Boolean(monitor && monitor.isMonitoring),
                                pointerDown: Boolean(monitor && monitor.isPointerDown), pendingSelection: Boolean(monitor && monitor.hasPendingSelection),
                                selectionTimerActive: Boolean(monitor && monitor.selectionChangeTimeout),
                                lastSelectionTextLength: monitor ? monitor.lastSelectionText.length : 0,
                                rangePresent: Boolean(currentRange), rangeCollapsed: currentRange ? currentRange.collapsed : null,
                                rangeInsideMonitor: Boolean(monitor && currentRange && monitor.container.contains(currentRange.commonAncestorContainer)),
                                rangeSuppressed: Boolean(monitor && currentRange && monitor.isSuppressedSelection(currentRange)),
                                iosSourceBridgePresent: Boolean(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.NativeBridge),
                                rangeClientBounds: bounds ? {top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right} : null,
                            };
                        } else throw new Error('Unsupported fixture document action');
                        break;
                    case 'teardown': teardown(); break;
                    default: throw new Error('Unsupported reader command');
                }
                return complete(request, value);
            } catch (_) {
                return result(request, 'rejected');
            }
        },
        takeResult: function(request) {
            if (!active || request.pageId !== configuration.pageId) return result(request, 'rejected');
            var entry = commandResults.get(request.requestId);
            if (!entry) return result(request, 'rejected');
            if (!entry.value) return result(request, 'pending');
            clearTimeout(entry.timer);
            commandResults.delete(request.requestId);
            return entry.value;
        },
        teardown: teardown,
    };
    if (document.readyState === 'loading') listen(document, 'DOMContentLoaded', begin, { once: true });
    else begin();
    listen(window, 'pagehide', teardown, { once: true });
})(__SLAX_READER_CONFIGURATION__);
