var ExtensionClass = function () {};
ExtensionClass.prototype = {
  run: function (arguments) {
    arguments.completionFunction({
      title: document.title.trim() || document.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() || '',
      url: document.URL,
      content: ''
    });
  }
};
var ExtensionPreprocessingJS = new ExtensionClass;
