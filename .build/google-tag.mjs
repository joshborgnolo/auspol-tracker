export const GOOGLE_TAG = `<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-PLSZ43VD"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
</script>`;

export function ensureGoogleTag(html) {
  return html.includes("gtm.js?id=GTM-PLSZ43VD") ? html : html.replace("<head>", "<head>\n" + GOOGLE_TAG);
}
