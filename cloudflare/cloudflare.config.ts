// Publishes the finished files to Cloudflare. The site uses a route, so its DNS records are not touched.
export default {
  worker: {
    name: 'aewaittimes-co-uk',
    triggers: [{ type: 'fetch', pattern: 'aewaittimes.co.uk/*', zone: 'aewaittimes.co.uk' }],
    workersDev: false,
    compatibilityDate: '2026-12-01',
    assets: { notFoundHandling: '404-page', htmlHandling: 'auto-trailing-slash' },
  },
}
