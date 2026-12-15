# Working totally off the Mac, for free (2026-12-14)

Rule: everything lives in GitHub (mikeideas/descent, private) and Claude's cloud workspace. The Mac is never a dependency.

## What already works with no Mac
- Code, builds, tests, publishing the playable page: cloud workspace + Claude artifact, played on the phone.
- Source: GitHub (free).

## What touched the Mac, and the fix
1. Assets (mocap zips, characters). The cloud workspace cannot reach itch.io or quaternius.com (blocked by the session's network allowlist; GitHub works). Free fix: Michael attaches each zip in chat once; Claude commits it to assets/ in the private repo (17 MB is well under GitHub's file limit). After that, no Mac. Alternative: allow the hosts under claude.ai Settings > Capabilities, but itch download links need a browser session, so attaching is simpler.
2. Hosting: Cloudflare, Michael's own account (free static hosting). Account still to confirm.
3. iOS app (App Store). Apple requires a macOS build. Free cloud Macs:
   - Codemagic: 500 free M2 minutes per month on an individual account.
   - GitHub Actions: free on public repos; on private repos Free plan gets 2,000 minutes but macOS costs 10x, so about 200 Mac minutes.
   Still paid: Apple Developer Program ($99/year). Michael signs into App Store Connect himself; Claude never enters passwords or codes.
   To confirm before relying on it: signing without a Mac via an App Store Connect API key.
4. Until the App Store build: "Add to Home Screen" from the web page gives a full-screen install on iPhone for free, no Mac.

## Sources
- https://docs.github.com/en/billing/concepts/product-billing/github-actions
- https://docs.codemagic.io/billing/pricing/
- https://capawesome.io/blog/comparing-ci-cd-platforms-for-ios-apps/

## Decisions 2026-12-14 (Michael)
- Zip attach: postponed. Workaround later: free CC0 humanoid from npm/GitHub-reachable sources, or attach when ready.
- Cloudflare: his own account under mikeluisdiaz@gmail.com (hosting). Claude does not sign in; Michael signs in (own Chrome profile), then Claude connects mikeideas/descent (wrangler.jsonc already in repo; ci/deploy.yml needs CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID as repo secrets, created by Michael).
- Repo public: approved. Secret scan clean (only secret-name references in ci/deploy.yml, no keys in history). GitHub needed a GitHub Mobile confirmation (Michael enters the number on his phone). Do NOT commit paid mocap/asset files into the public repo (licences forbid redistribution); keep those in the private brain repo or out of git.
