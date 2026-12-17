/* Language-aware static entry route. Links remain available without JavaScript. */
(function () {
  var root = document.documentElement;
  var supported = (root.getAttribute('data-locales') || '').split(',').filter(Boolean);
  var fallback = root.getAttribute('data-default-locale') || 'en';
  var base = (root.getAttribute('data-base') || '').replace(/\/$/, '');
  var saved = null;

  try { saved = localStorage.getItem('ma-lang'); } catch (error) { /* private mode */ }

  var choice = supported.indexOf(saved) !== -1 ? saved : null;
  location.replace(base + '/' + (choice || fallback) + '/');
})();
