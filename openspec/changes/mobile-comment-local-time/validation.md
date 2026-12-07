# Validation

## Version

On December 1, 2026, the requester confirmed Mobile 1.0.36 (811) for P2-12 and P2-13.

## Automated checks

- `TZ=Asia/Shanghai pnpm mobile -- check` with Kotlin 2.2.21 passed architecture, type checking, and the Mobile suite with 1,400 passes, three dependency-gated skips, and zero failures. The three skipped Kotlin image registry, offline engine, and PDF pull transport cases passed separately when given the matching OkHttp, Okio, and coroutines JVM classpaths.
- `SLAX_MOBILE_NO_LOCAL_CONFIG=1 EXPO_NO_DOTENV=1 pnpm mobile -- bundle` exported iOS and Android bundles.
- `pnpm exec openspec validate --all --strict` and `git diff --check` passed.

## Running environment

- iOS 26.5, iPhone 17 Pro simulator, 402 pt wide, light appearance, Chinese app locale, Asia/Shanghai. Reused the isolated native feedback fixture application and bundled the current JavaScript with a newly generated synthetic data revision. In the HTML Reader, the prepared open-comment action showed an unnamed current author as `你` and an author with a public nickname as `Other Fixture Reader`. A root stored as `2026-11-30T12:00:00` and a reply stored as `2026-11-30T20:00:00+08:00` both displayed `2026-11-30 20:00`. The same panel showed a deleted ancestor and its visible child.
- Android- and iOS-configured HTML DOM fixtures also verified both timestamp representations against the optimistic UTC representation, before and after redraw in the Shanghai time zone. The PDF annotation grouping test verified both wire timestamps on a real grouped thread. The mounted comment-panel test verified the labels, reply target, profile hydration, and profile hiding.
- The iOS simulator reached the synthetic PDF Reader route but its document stayed in the loading state after cache fill. Native PDF comment rendering remains unverified.
- An agent-run physical-device scenario, native Android comment rendering, and additional appearance and width captures were not completed.

## Review

An independent regression review found that profile hydration could refresh the row while the reply label retained its earlier nickname. The panel now resolves that label against the matching current row and the regression test covers the refresh. Review covered the profile visibility gate, stable reply target, stroke timestamps, and unchanged annotation permissions. No additional important findings remained in the scoped code review.

On December 1, 2026, the requester explicitly confirmed that they had personally tested and accepted both P2-12, comment author labels, and P2-13, comment timestamp display. No further adjustments were requested. The confirmation did not specify the device, renderer, or time zones exercised.
