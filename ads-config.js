/*
 * IRON FRONT — AdSense H5 Games configuration
 * An approved publisher must add the AdSense publisher ID below.
 * Example format: ca-pub-1234567890123456
 * Keep test mode enabled while validating the integration.
 */
window.IRON_FRONT_ADSENSE_CLIENT = '';
window.IRON_FRONT_ADSENSE_TEST_MODE = false;

window.adsbygoogle = window.adsbygoogle || [];
window.adBreak = window.adConfig = function(options) {
  window.adsbygoogle.push(options);
};

(function loadIronFrontGameAds() {
  const client = String(window.IRON_FRONT_ADSENSE_CLIENT || '').trim();
  if (!/^ca-pub-\d+$/.test(client)) return;

  const tag = document.createElement('script');
  tag.async = true;
  tag.crossOrigin = 'anonymous';
  if (window.IRON_FRONT_ADSENSE_TEST_MODE) {
    tag.setAttribute('data-adbreak-test', 'on');
  }
  tag.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(client);
  tag.onload = function() {
    window.adConfig({
      sound: 'off',
      preloadAds: 'on'
    });
  };
  document.head.appendChild(tag);
})();
