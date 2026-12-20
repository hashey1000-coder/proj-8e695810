import { AD_SCRIPT_SRC, CONSENT_EVENT, CONSENT_STORAGE_KEY } from "@/lib/site";

/**
 * Loads the ad network's script — but only once the visitor has accepted
 * cookies, either on an earlier visit (read from storage on load) or by
 * clicking Accept now (CookieConsent fires CONSENT_EVENT). The privacy policy
 * promises no advertising cookies before consent in the UK, and the network's
 * script ships no consent tool of its own, so it must not load unconditionally.
 *
 * Withdrawing consent stops the script loading on later page loads; a script
 * already running for the current page can't be unloaded.
 *
 * Rendered near the end of <body>, so the ad containers already exist when it
 * runs. The script watches the page for new containers, so slots on pages
 * reached by client-side navigation fill too.
 */
export function AdNetwork() {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `
          (function () {
            var loaded = false;
            function load() {
              if (loaded) return;
              loaded = true;
              var s = document.createElement('script');
              s.src = ${JSON.stringify(AD_SCRIPT_SRC)};
              s.async = true;
              document.head.appendChild(s);
            }
            try {
              if (localStorage.getItem(${JSON.stringify(CONSENT_STORAGE_KEY)}) === 'granted') load();
            } catch (e) {}
            window.addEventListener(${JSON.stringify(CONSENT_EVENT)}, function (e) {
              if (e && e.detail === 'granted') load();
            });
          })();
        `,
      }}
    />
  );
}
