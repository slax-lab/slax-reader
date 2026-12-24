# Discover layout verification

- Captured the same public Discover page in Chromium at 1440 × 1100 before and after substituting the locally compiled page styles. The content left edge moved from 32px to 148px and the content width changed from 1376px to 1144px. The desktop header and main column both use a 1200px border box.
- Compared the Inbox header reference and Discover layout at 320, 375, 390, 420, 421, 480, 768, 900, 1024, 1200, 1280, 1440 and 1920 CSS pixels in light, dark and e-ink modes. All 39 combinations matched the logo and theme control bounds, retained the language control position across theme initialization, and had no page-level horizontal overflow. At 1440px, hovering expanded the theme picker from 28px to 84px and leaving restored 28px.
- Rendered the two Vue header templates with the real theme and language templates in an isolated Chromium fixture. Simulated Inbox → Discover → Inbox across both languages and signed-in and anonymous actions at each of the 13 widths. All 52 round trips kept the shared controls aligned before and after mounting. At 420px and below both headers used the compact logo.
- The fixture stubbed Nuxt routing, client-only mounting, the account state and unrelated Inbox actions. Full authenticated navigation was not exercised.

## Empty state and masthead

- Tested the offline preview built with the Discover Vue template and compiled styles in Chromium. Verified the fluid masthead in both populated and empty states at 17 viewport widths from 300px to 1440px. The title stayed on one line without overflow and measured 43.175px, 43.2px and 43.225px at 767px, 768px and 769px. The lower and upper limits held at 32px and 54px. Switched to the empty state and verified the prompt, both actions, the 32px gap and the absence of an outer card in light, dark and e-ink modes at 320, 375, 390, 421, 768, 1280 and 1440px.
- At 1440 × 700 the top spacing after the dateline was 168px. At 390 × 760 it was 96px. The group moved down by 120px and 48px respectively. No horizontal overflow was observed.
- Also checked the English prompt, local feedback dialog and return to the populated state. Email and feedback delivery are simulated in the offline preview.

## Lead proportions

- Tested the updated Vue template and styles in the offline Chromium preview at 320, 390, 768, 900, 901, 960, 1024, 1100, 1200 and 1440px with the sample headline and a fourfold longer variant. Every image retained its 16:10 ratio. At widths above 900px the columns retained a 36px gap. The follow-up below replaces the original vertical centering. At 900px and below the image stacked above the text with an 18px gap. Neither variant produced horizontal page overflow.
- Verified a 40/60 split after subtracting the gap at every tested width above 900px. At a 1440px viewport the cover changed from 488 × 305px to approximately 443 × 277px and the text column grew from 620px to approximately 665px. Both captures used the same sample article.
- Switched the preview to an article pool with no covers, verified a text-only lead and no secondary cover row, then restored the pictured layout. The preview simulates absent covers. Production cover validation and article ranking are unchanged.

## Article subscription controls

- Used the offline preview in Chromium. Verified the decorative plus on all 12 article chips and its absence on collection wall buttons. Checked subscribe, pointer hover, pointer exit, keyboard focus and unsubscribe. The preview simulates subscription state locally.
- At 1440px the subscribed label started 16px after the name instead of 66px. Neither label moved on hover or keyboard focus. The divider and unsubscribe label appeared without a background or border. Keyboard focus also underlined the unsubscribe label. Tested light, dark and e-ink modes.
- Tested the subscribed second slide at 320, 360, 374, 375, 390, 420, 768, 769, 1024 and 1440px with English and Chinese controls. The name remained visible and the reserved area fit the row. Added component coverage for the inline variant.
- At 1440px and 390px, the inline Subscribe icon and label changed from muted text to the accent color on hover. Chromium reported identical bounds for the button, icon, label and collection name before and after hover and keyboard focus in both the carousel and article strip. Pointer exit restored the initial color.

## Featured carousel

- Ran the carousel script and compiled Vue templates and styles in the offline Chromium preview. Hover kept the fourth story visible for more than six seconds. Leaving started a new six-second interval, followed by the first and second stories in order. Verified keyboard focus suspension.
- In reduced-motion mode the four position buttons remained usable. Checked each position at 320, 390, 768, 900, 901, 1024 and 1440px. The following section retained its document position, and there was no horizontal overflow. With no covers the preview showed one text-only lead without controls. With no collections the carousel was absent.
- Compiled the Discover page, carousel and subscription button with the Vue SFC compiler. The preview uses local fixtures and simulated subscription actions. Production analytics delivery was not exercised.
- Verified the simplified controls in Chromium. The first bar and cover started at 148px on a 1440px viewport and 28px on a 390px viewport. Only four bars appeared in the four-story fixture. Hover, pointer exit, automatic rotation, keyboard selection and forced-color focus passed.

## Recent article strip

- Tested one-line and two-line examples, a longer fixture, pointer exit and keyboard navigation in Chromium. The title expanded from 24px to 48px without moving the metadata slot or scrollbar. Short titles retained their metadata. Checked the two-line cap between 320px and 1440px.
- Verified a 3px painted thumb within an 11px target using the inactive position bar color. Dragging the native thumb moved the strip by 520px. Other engines may use the platform's thin scrollbar dimensions.

- Verified that the featured and recent article covers zoom to 104% within the existing frame and return to their initial size on pointer exit. Checked the reduced-motion and e-ink exceptions.

## Suggestion divider and hands-on review

- On 2026-12-24 the requester tried the local Discover preview with sample articles and provided screenshots of the carousel, subscription states, the scrolled strip and the suggestion area. They requested a pull request after one final adjustment, a divider above the unboxed suggestion area.
- After that adjustment, the implementer checked the populated footer at 1440, 768, 390 and 320px in Chromium. Only the 1px top border was present, with transparent background, two actions and no horizontal overflow. In light, dark and e-ink modes the divider matched the collection grid edges. The feedback dialog opened and closed, and the empty state had no additional divider.
- The PR compares the dev template at dc0291c5 and the updated template at 1440px using the same synthetic articles, language, light theme and empty data. No preview HTML or media is tracked.

## Automated checks and scope

- From an isolated copy with the frozen workspace dependencies and generated Nuxt types, ran `pnpm test tests/unit/pages/discovery.spec.ts tests/unit/components/Collection/SubscribeCollectionButton.spec.ts tests/unit/utils/discovery.spec.ts tests/unit/utils/discoveryAnalytics.spec.ts tests/unit/components/Discovery/ tests/unit/components/Layouts/BookmarksLayout.spec.ts` under apps/web. All 66 tests in seven files passed after the follow-up.
- Targeted ESLint reported zero errors and one unused-selector warning for the adjacent metadata selector with `:has(a:focus-visible)`. The selector was exercised by keyboard navigation in Chromium.
- `pnpm exec vue-tsc --noEmit -p .nuxt/tsconfig.app.json` reported 13 errors in unchanged files. Running the same check on dev at dc0291c5 produced identical output.
- The requested layout and interactions were verified in local Chromium fixtures. End-to-end verification is partial. The preview replaces routing, account data, network responses and submission handlers. Live sign-in, subscription persistence, email, feedback delivery, analytics ingestion and unrelated app smoke journeys were not tested.

## Follow-up checks in the local Chromium preview

On 2026-12-24 the requester exercised the local sample-data preview, switched between stories with different excerpt lengths and scrolled to the missing images at the end of the strip. Their screenshots informed the fixed text inset, smaller Inbox control, navy pulse, idle scrollbar, neutral panels and divider. They also requested softer strip edges and then asked to include the follow-up in the original PR, reduce the collection names to 20px and align the scrollbar with the divider.

- Measured all four slides at 320, 390, 768, 900, 901, 1024, 1200 and 1440px. The collection row began 28px below the top of the picture above 900px and 18px below the picture on stacked layouts. Short and long excerpts had the same starting position. No page overflow occurred.
- At 1440px the Inbox link retained a 14px label and a 1px border in a 32px-high control. Hover and keyboard focus kept the same bounds. The link opened the simulated Inbox. A touch viewport at 390px retained a 40px target.
- In the sample strip, both missing covers kept their neighbors’ title and metadata baselines. The navy pulse ran for 2.4s with adjacent layers offset by 0.6s. Checked static reduced-motion and e-ink fallbacks and that offscreen placeholders stopped pulsing. The component tests exercise loading and rejected images.
- At 1440px the strip faded on the right at the start, on both sides at an intermediate position and only on the left at the end. Resizing a shorter set removed both fades. Forced colors disabled the mask. The strip retained its height throughout scrolling. Verified the 800ms thumb timeout and reset with fake timers.
- The 1px separator above the collection wall spanned 1144px at 1440px. Verified that all collection panels shared a solid surface in each theme. Checked subscribe, hover, unsubscribe, opening and closing a collection, and Chinese and English button bounds at 320, 390, 600, 768, 901 and 1440px. At narrow widths the action can wrap below the count, and shows one label at a time.
- With native scrollbars enabled in Chromium at 320, 390, 768, 769 and 1440px, the 11px scrollbar target overlapped the divider by 6px, centering the painted 3px thumb on the 1px line. Scrolling and returning to idle preserved the divider position. Dragging on the line moved the strip from 476px to 916px at desktop width. Collection names measured 20px above 768px and 17px at and below it.
- After the requester flagged unequal section spacing, measured both heading boxes in Chromium at 320, 390, 768 and 1440px across light, dark and e-ink themes. Each began 40px below its divider. The scrollbar target still overlapped the lower rule by 6px, with no horizontal page overflow.
- Checked the requested collection badge blur in Chromium with sample data at 1440px and 390px. Light and dark themes applied the shared 16px backdrop blur. E-ink retained an opaque white badge with black text and no blur. Badge bounds stayed unchanged between themes, and clicking through the badge opened the collection at both widths.
- At 1440px and 390px, Chromium reported a 1px black inner border with 0.03 alpha on all 12 sample article frames in light and dark themes. E-ink retained the solid border. The frame and border stayed fixed while hovering and leaving both cover types, with no horizontal page overflow. Adding tests/theme/fork-tokens.spec.ts to the targeted run gave 73 passing tests in eight files.
