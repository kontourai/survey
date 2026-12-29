# Changelog

## [9.3.0](https://github.com/kontourai/survey/compare/v9.2.1...v9.3.0) (2026-12-29)


### Features

* start an isolated review and inspect evidence beside each choice ([#398](https://github.com/kontourai/survey/issues/398)) ([b6f7a95](https://github.com/kontourai/survey/commit/b6f7a954ab9bb362cde7b4f514728cafcefc1213))


### Fixes

* let the review console stop with a browser tab still open ([#400](https://github.com/kontourai/survey/issues/400)) ([ec7a15d](https://github.com/kontourai/survey/commit/ec7a15d33d129f434a02e5ed93a40f0f368d5834))

## [9.2.1](https://github.com/kontourai/survey/compare/v9.2.0...v9.2.1) (2026-12-23)


### Fixes

* **build:** accept @kontourai/ui 1.21 ([9781938](https://github.com/kontourai/survey/commit/9781938253de418439dac133f0a1b391455e4615))
* **review-card:** keep selected button text readable on its tint ([9781938](https://github.com/kontourai/survey/commit/9781938253de418439dac133f0a1b391455e4615))
* **review-workbench:** keep decision text and highlights readable ([#394](https://github.com/kontourai/survey/issues/394)) ([9781938](https://github.com/kontourai/survey/commit/9781938253de418439dac133f0a1b391455e4615))

## [9.2.0](https://github.com/kontourai/survey/compare/v9.1.0...v9.2.0) (2026-12-17)


### Features

* let signed-in hosts confirm Survey review card requests ([#387](https://github.com/kontourai/survey/issues/387)) ([753e90e](https://github.com/kontourai/survey/commit/753e90e6a8501a8e2d0bbcd508f9552f2036dbb4))

## [9.1.0](https://github.com/kontourai/survey/compare/v9.0.0...v9.1.0) (2026-12-14)


### Features

* group authorized reviews and compare exact evidence bindings ([#385](https://github.com/kontourai/survey/issues/385)) ([bdde118](https://github.com/kontourai/survey/commit/bdde118aae9616a8c358d994369c50aec640f23e))

## [9.0.0](https://github.com/kontourai/survey/compare/v8.4.0...v9.0.0) (2026-11-12)


### ⚠ BREAKING CHANGES

* buildSurveyTrustBundle now emits the verification policy survey.review-outcome.v1 and every projected claim names it in verificationPolicyId. Copying Survey claims into a bundle without that policy now fails validateTrustBundle (the claim references an unknown policy), and from Surface 5.0 such a claim derives proposed. A consumer policy keyed on the claims' claimType no longer governs Survey claims, because verificationPolicyId takes precedence: for example an agent-reviewed claim that derived proposed under a consumer policy requiring human_attestation now derives verified under Survey's policy. To apply your own policy, give it its own id and point the claims' verificationPolicyId at it.

### Features

* derive verified for reviewed claims on Surface 5 and 6 and widen the range ([#375](https://github.com/kontourai/survey/issues/375)) ([475141f](https://github.com/kontourai/survey/commit/475141f8cc1bd91a765e6822e3ccf878e3a0382c)), closes [#367](https://github.com/kontourai/survey/issues/367)


### Documentation

* map producer and record contracts to source ([#365](https://github.com/kontourai/survey/issues/365)) ([2636fbf](https://github.com/kontourai/survey/commit/2636fbfc04b1ed6e07bfd1d20d0f671204c5226c))

## [8.4.0](https://github.com/kontourai/survey/compare/v8.3.0...v8.4.0) (2026-11-03)


### Features

* host-attested reviewerKind on review outcomes ([#360](https://github.com/kontourai/survey/issues/360)) ([5387632](https://github.com/kontourai/survey/commit/5387632dbe26ca8d6b7c8c9904d95d8c2f908f91))

## [8.3.0](https://github.com/kontourai/survey/compare/v8.2.1...v8.3.0) (2026-11-03)


### Features

* add reviewed entity relationship workflow ([#358](https://github.com/kontourai/survey/issues/358)) ([da1e74c](https://github.com/kontourai/survey/commit/da1e74c60f96cd8f77dceaacc8ca1a3bbfb84d47))


### Fixes

* retain ownership of browser concurrency probe ports ([#351](https://github.com/kontourai/survey/issues/351)) ([669e927](https://github.com/kontourai/survey/commit/669e9272bc9a90c9313cccb0e586cedf63fdbc81))

## [8.2.1](https://github.com/kontourai/survey/compare/v8.2.0...v8.2.1) (2026-10-14)


### Documentation

* declare product purpose and verified building blocks ([#343](https://github.com/kontourai/survey/issues/343)) ([cacc0d8](https://github.com/kontourai/survey/commit/cacc0d82ec41da95e03180efaa20139e38ef7a56))
* pin a Surface major that shares Survey's copy ([#347](https://github.com/kontourai/survey/issues/347)) ([18972ca](https://github.com/kontourai/survey/commit/18972ca970c1ebafbed5219618957c158f47e493))

## [8.2.0](https://github.com/kontourai/survey/compare/v8.1.1...v8.2.0) (2026-10-13)


### Features

* clarify producer review actions and saved submission ([#341](https://github.com/kontourai/survey/issues/341)) ([9cc03cd](https://github.com/kontourai/survey/commit/9cc03cd6e8ab028d895ad49eae0542f2422b45d8))

## [8.1.1](https://github.com/kontourai/survey/compare/v8.1.0...v8.1.1) (2026-10-12)


### Fixes

* close active review event streams during server shutdown ([#337](https://github.com/kontourai/survey/issues/337)) ([87f82c6](https://github.com/kontourai/survey/commit/87f82c602f1e11fdc70c86bf228f6269670e42fa))
* close owned event streams during review console shutdown ([9f2c6d0](https://github.com/kontourai/survey/commit/9f2c6d013eede07f1f963e0f2c4811ca741fb744))

## [8.1.0](https://github.com/kontourai/survey/compare/v8.0.0...v8.1.0) (2026-10-12)


### Features

* connect saved Survey reviews to producer workflows ([#335](https://github.com/kontourai/survey/issues/335)) ([cf46424](https://github.com/kontourai/survey/commit/cf464247efba98351ac955f62369c49d93676105))
* let producers apply saved console reviews ([17b47f7](https://github.com/kontourai/survey/commit/17b47f786254f94a07e497c7b66225f68c085edf))


### Fixes

* keep consumed review sessions immutable across MCP and console ([3122abc](https://github.com/kontourai/survey/commit/3122abc9142deb87b4efafd8b6e241250a8c4d90))
* **review-workbench:** resync @kontourai/ui 1.18 tokens; host overrides win in every mode ([#325](https://github.com/kontourai/survey/issues/325)) ([25fc27c](https://github.com/kontourai/survey/commit/25fc27c3c6d3451ee3d4ad522778f2ed0ec03448)), closes [#323](https://github.com/kontourai/survey/issues/323)


### Documentation

* adopt docs-kit gate, Pages site, and MCP bundle ([#330](https://github.com/kontourai/survey/issues/330)) ([84074f2](https://github.com/kontourai/survey/commit/84074f2041efb5933d6d9a1513268e0d94e8b2ab))
* **readme:** add Docs badge to the header ([#334](https://github.com/kontourai/survey/issues/334)) ([6bd149d](https://github.com/kontourai/survey/commit/6bd149d90e2f99e8b5e752b2555057e982c9235d))

## [8.0.0](https://github.com/kontourai/survey/compare/v7.0.0...v8.0.0) (2026-09-29)


### ⚠ BREAKING CHANGES

* field states, decision carry-forward, score-blind audit; require import provenance ([#321](https://github.com/kontourai/survey/issues/321))

### Features

* field states, decision carry-forward, score-blind audit; require import provenance ([#321](https://github.com/kontourai/survey/issues/321)) ([0d8b6c7](https://github.com/kontourai/survey/commit/0d8b6c78387a68820c6ab667c130141e35ebbdac))

## [7.0.0](https://github.com/kontourai/survey/compare/v6.1.0...v7.0.0) (2026-09-29)


### ⚠ BREAKING CHANGES

* ReviewWorkbenchDecision gains the select-proposed member, ReviewQueueExtractionIssueCode gains import-invalid, ReviewSessionReplayIssueCode gains invalid-conflict-selection, and ReviewSessionReplayWarning gains unverified-extraction-queue. buildCanonicalReviewedTrustInput refuses an accept-proposed result on a conflict item. Stored sessions and existing decision kinds keep their meaning.

### Features

* choose one value of a conflict in review; reload paths check the stored extraction import ([#318](https://github.com/kontourai/survey/issues/318)) ([9570ceb](https://github.com/kontourai/survey/commit/9570ceb7f762b9bde603ca4bfcac3a5e9a2b1797))
* export confidence-less proposals to Surface 4.1+; flag unreadable excluded entries ([#316](https://github.com/kontourai/survey/issues/316)) ([69b7d69](https://github.com/kontourai/survey/commit/69b7d69ab6ca92c298134bfc4913fc09b55a947e)), closes [#310](https://github.com/kontourai/survey/issues/310) [#315](https://github.com/kontourai/survey/issues/315)

## [6.1.0](https://github.com/kontourai/survey/compare/v6.0.0...v6.1.0) (2026-09-28)


### Features

* SupportVerifier port and immutable CandidateVerification record ([#313](https://github.com/kontourai/survey/issues/313)) ([45a7662](https://github.com/kontourai/survey/commit/45a76626e5ff7c2c4d6f51eeae6e244f3d019553))

## [6.0.0](https://github.com/kontourai/survey/compare/v5.0.0...v6.0.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* every import record now carries status.provenance, and ExtractionEnvelopeImportDiagnostic gains the excerpt-mismatch member.

### Features

* verify excerpts against the prepared artifact at import; keep negative posture over incomplete extraction ([#309](https://github.com/kontourai/survey/issues/309)) ([521a5c7](https://github.com/kontourai/survey/commit/521a5c73bbc4fded018d221d29877e83800bbb19))

## [5.0.0](https://github.com/kontourai/survey/compare/v4.0.0...v5.0.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* envelope ReviewItem names are derived from the claim slot instead of the proposal index, and envelopes that repeat a claim produce fewer items; proposals sharing a claim must return identical claim targets. PortableExtractionProposal.confidence is optional. candidateForDecision and keepActionDecision refuse ambiguous roles.

### Features

* envelope partial coverage, optional confidence, one candidate set per claim ([#303](https://github.com/kontourai/survey/issues/303)) ([fa33ce2](https://github.com/kontourai/survey/commit/fa33ce296cb56804704b038d84e72634e04ebd32)), closes [#286](https://github.com/kontourai/survey/issues/286)

## [4.0.0](https://github.com/kontourai/survey/compare/v3.0.0...v4.0.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* buildSurveyTrustBundle, reviewedCandidateResolution and reviewedCurrentProposedResolution throw ReviewAgreementError for inputs they accepted before. See docs/upgrade-guide.md.
* **calibration:** `calibration: true` (or an options object without `experimentalConclusionValue: true`) no longer sets `conclusionConfidence.value`. `deriveCalibration` returns `suggestedThreshold: undefined` for bins below 30 samples or whose Wilson lower bound misses the target, and skips multi-candidate sets without a "proposed" role marker.

### Features

* **interpretation:** gleaned and answerImpact reading kinds on the Interpretation record ([#259](https://github.com/kontourai/survey/issues/259)) ([#261](https://github.com/kontourai/survey/issues/261)) ([3c224ad](https://github.com/kontourai/survey/commit/3c224ad3b0829c1445642fb33f46c6c99b957c5f))
* **kit:** declare builder.build workflow routing ([#249](https://github.com/kontourai/survey/issues/249)) ([dded2b2](https://github.com/kontourai/survey/commit/dded2b2e0a69c71076600570f6f3ffe692243949))


### Fixes

* **calibration:** guard calibration output until labels and sample bounds are sound ([#283](https://github.com/kontourai/survey/issues/283)) ([a018d96](https://github.com/kontourai/survey/commit/a018d96063c11c2646f85a4e1eba572d88f01834))
* claim/review agreement, envelope keys, Surface 3.x range, lock PID reuse ([#299](https://github.com/kontourai/survey/issues/299)) ([8782a11](https://github.com/kontourai/survey/commit/8782a11359166914d99ff5e6f5c26da253ee65f9)), closes [#290](https://github.com/kontourai/survey/issues/290)
* **console,mcp:** serialize session writes and reject stale console saves ([#285](https://github.com/kontourai/survey/issues/285)) ([9934b92](https://github.com/kontourai/survey/commit/9934b9244308ea3455bd9ddb234e6cde34959e50))
* **producer-profile:** refuse out-of-range auto-accept inputs and project system authority ([#282](https://github.com/kontourai/survey/issues/282)) ([c01bf1e](https://github.com/kontourai/survey/commit/c01bf1e7cba8782b86042b7702ec2723d11a83e6)), closes [#280](https://github.com/kontourai/survey/issues/280)
* record the proposal's served model on imported candidates ([#302](https://github.com/kontourai/survey/issues/302)) ([60eee0b](https://github.com/kontourai/survey/commit/60eee0b09b1c5748a6d5dcafdf85c92dba477a54))


### Documentation

* **agents:** point UI work at the Kontour DESIGN.md ([#297](https://github.com/kontourai/survey/issues/297)) ([c8bc833](https://github.com/kontourai/survey/commit/c8bc8336c18c102ef36c62a0c055528f7100060f))

## [3.0.0](https://github.com/kontourai/survey/compare/v2.5.0...v3.0.0) (2026-08-02)


### ⚠ BREAKING CHANGES

* `StatementBadge` is now `TrustStatus | "contradicted" | "unsupported"`. Statements whose asserted value contradicts a supporting answer now badge "contradicted" instead of "verified"/"assumed"/"stale"; a claim deriving to "unknown"/"proposed" now badges that status instead of "unsupported"; and a "superseded" answer badges "superseded" instead of "rejected". `UtteranceStatement` gains five required-to-read fields.

### Features

* serve MCP 2026-07-28 and legacy clients ([5acce73](https://github.com/kontourai/survey/commit/5acce7335f2678d16935d99d8d707431d0ed9122))


### Fixes

* badge an agent statement against its own asserted value, not just the target ([#248](https://github.com/kontourai/survey/issues/248)) ([b12c555](https://github.com/kontourai/survey/commit/b12c555118f9cb5a0d141fe98194849963326b66))

## [2.5.0](https://github.com/kontourai/survey/compare/v2.4.3...v2.5.0) (2026-07-29)


### Features

* typed bridge to surface's reviewed-extraction contract (surface[#194](https://github.com/kontourai/survey/issues/194)) ([#239](https://github.com/kontourai/survey/issues/239)) ([45962e0](https://github.com/kontourai/survey/commit/45962e0835f25f96239b32fe8b18ecd80085e362))

## [2.4.3](https://github.com/kontourai/survey/compare/v2.4.2...v2.4.3) (2026-07-29)


### Fixes

* accept the max-chunks partial reason ahead of the producer emitting it ([#237](https://github.com/kontourai/survey/issues/237)) ([09606b4](https://github.com/kontourai/survey/commit/09606b46f33fbae11da4b4caca6c632917f70d3c))

## [2.4.2](https://github.com/kontourai/survey/compare/v2.4.1...v2.4.2) (2026-07-28)


### Fixes

* **deps:** bump the kontourai group and re-sync vendored workbench tokens ([#228](https://github.com/kontourai/survey/issues/228)) ([ad2f323](https://github.com/kontourai/survey/commit/ad2f323314af0a8b66d11d53610bee1e302706d6))

## [2.4.1](https://github.com/kontourai/survey/compare/v2.4.0...v2.4.1) (2026-07-28)


### Documentation

* write the 1.x -&gt; 2.x upgrade-guide section ([#211](https://github.com/kontourai/survey/issues/211)) ([#225](https://github.com/kontourai/survey/issues/225)) ([73b75bd](https://github.com/kontourai/survey/commit/73b75bd44d5942987f1cf669e1536e8dd4e8af6b))

## [2.4.0](https://github.com/kontourai/survey/compare/v2.3.0...v2.4.0) (2026-07-27)


### Features

* **review-workbench:** own queue-binding attestation instead of each consumer rediscovering it ([#222](https://github.com/kontourai/survey/issues/222)) ([0b02017](https://github.com/kontourai/survey/commit/0b020179cc4035f066554227131886bb0f42d06d))

## [2.3.0](https://github.com/kontourai/survey/compare/v2.2.4...v2.3.0) (2026-07-27)


### Features

* **review-workbench:** publish the highlight and audit-row hooks consumers were reaching past ([#209](https://github.com/kontourai/survey/issues/209)) ([d69d681](https://github.com/kontourai/survey/commit/d69d6817d2debdd7261536d8334f6a8ae9caf7bc))

## [2.2.4](https://github.com/kontourai/survey/compare/v2.2.3...v2.2.4) (2026-07-27)


### Documentation

* use US spellings ([#206](https://github.com/kontourai/survey/issues/206)) ([b542bf5](https://github.com/kontourai/survey/commit/b542bf5316a854b8eca720d0b85e65df7f8f893b))

## [2.2.3](https://github.com/kontourai/survey/compare/v2.2.2...v2.2.3) (2026-07-26)


### Fixes

* **review-workbench:** repair the embedded workbench's dead tokens and undecidable items ([#204](https://github.com/kontourai/survey/issues/204)) ([506f9db](https://github.com/kontourai/survey/commit/506f9dbe304a925ddd6a16b34974962a83fd4877)), closes [#201](https://github.com/kontourai/survey/issues/201) [#202](https://github.com/kontourai/survey/issues/202) [#203](https://github.com/kontourai/survey/issues/203)

## [2.2.2](https://github.com/kontourai/survey/compare/v2.2.1...v2.2.2) (2026-07-26)


### Fixes

* bind example review evidence to the field it supports ([#199](https://github.com/kontourai/survey/issues/199)) ([8b9df14](https://github.com/kontourai/survey/commit/8b9df1447cc83adb5f7ac0d0349fe9bcc8229efd))

## [2.2.1](https://github.com/kontourai/survey/compare/v2.2.0...v2.2.1) (2026-07-24)


### Fixes

* hide inert single-page navigation ([#197](https://github.com/kontourai/survey/issues/197)) ([6f6c0a2](https://github.com/kontourai/survey/commit/6f6c0a24d63ddd72e59e856a385b38b45e970d5e))

## [2.2.0](https://github.com/kontourai/survey/compare/v2.1.0...v2.2.0) (2026-07-24)


### Features

* scale extraction review navigation ([#194](https://github.com/kontourai/survey/issues/194)) ([6a593c3](https://github.com/kontourai/survey/commit/6a593c3c3a14faa04cde29755eb71457f24f8aab))

## [2.1.0](https://github.com/kontourai/survey/compare/v2.0.0...v2.1.0) (2026-07-24)


### Features

* **inspector:** preserve PDF layout provenance ([#190](https://github.com/kontourai/survey/issues/190)) ([13620b2](https://github.com/kontourai/survey/commit/13620b2c80f8f84d78f59da8e5875bf2a1baa09f))


### Fixes

* scan untracked public content ([#184](https://github.com/kontourai/survey/issues/184)) ([ee82ad1](https://github.com/kontourai/survey/commit/ee82ad1bbeffe847b2721f011f97c2c5280a728d))
* **test:** isolate foreign Git fixture environment ([#192](https://github.com/kontourai/survey/issues/192)) ([7e1f432](https://github.com/kontourai/survey/commit/7e1f4325d9329e15f7b9de7fe36e3cabbac60a50))

## [2.0.0](https://github.com/kontourai/survey/compare/v1.19.0...v2.0.0) (2026-07-23)


### ⚠ BREAKING CHANGES

* remove model-provider adapters ([#180](https://github.com/kontourai/survey/issues/180))

### Features

* fold extraction improvement dispositions ([#176](https://github.com/kontourai/survey/issues/176)) ([57eabb0](https://github.com/kontourai/survey/commit/57eabb03d8367401d474fe9b86b12b6d7800f09e))
* project canonical reviewed trust input ([dafaf1d](https://github.com/kontourai/survey/commit/dafaf1d5e9a02a30c4324183f82f4caa0136c1e4))
* project canonical reviewed trust input ([#183](https://github.com/kontourai/survey/issues/183)) ([4b9c4a7](https://github.com/kontourai/survey/commit/4b9c4a7009ad5015a95079173f890186e283bd1a))
* remove model-provider adapters ([#180](https://github.com/kontourai/survey/issues/180)) ([9f31487](https://github.com/kontourai/survey/commit/9f31487a6285cd1f2d58b11fab34fc6af101cdf7))


### Fixes

* isolate concurrent Playwright servers ([#181](https://github.com/kontourai/survey/issues/181)) ([55c9a03](https://github.com/kontourai/survey/commit/55c9a03abc4868c437793eaf36c8608b35cf9140))

## [1.19.0](https://github.com/kontourai/survey/compare/v1.18.1...v1.19.0) (2026-07-22)


### Features

* govern extraction-improvement drafts, dispositions, and reversible activation requests ([#174](https://github.com/kontourai/survey/pull/174)) ([efb2cff](https://github.com/kontourai/survey/commit/efb2cff68fd9363d42e119061d3793309c9a7882))


### Fixes

* scope repeated survey projection ids ([#171](https://github.com/kontourai/survey/issues/171)) ([91e25df](https://github.com/kontourai/survey/commit/91e25df782df2e68e4117c903b9490e65ec15ef4))
* align advisory Trust Verify behavior with its documented missing-evidence policy ([#174](https://github.com/kontourai/survey/pull/174)) ([efb2cff](https://github.com/kontourai/survey/commit/efb2cff68fd9363d42e119061d3793309c9a7882))

## [1.18.1](https://github.com/kontourai/survey/compare/v1.18.0...v1.18.1) (2026-07-20)


### Fixes

* omit undefined review session fields ([27f411c](https://github.com/kontourai/survey/commit/27f411ca230e944ec58bf38434141eb3e29c19f5))
* omit undefined review session fields ([d8cabd2](https://github.com/kontourai/survey/commit/d8cabd28a088fae0482e428a450bf998b2da4ece))

## [1.18.0](https://github.com/kontourai/survey/compare/v1.17.0...v1.18.0) (2026-07-20)


### Features

* inspect extraction evidence in source ([cd92b2a](https://github.com/kontourai/survey/commit/cd92b2aec88575bc32703763b9a7e777560c8d65))
* inspect extraction evidence in source ([66b9d76](https://github.com/kontourai/survey/commit/66b9d767074ea1d1cb11e2f4cea5e27e3e146498))


### Fixes

* omit absent review decision fields ([438ca9d](https://github.com/kontourai/survey/commit/438ca9d5b30f50d227b9db18c5b9c82ac8d5d817))
* omit absent review decision fields ([1fa9767](https://github.com/kontourai/survey/commit/1fa97670562ec0f7a81bdbc0b1eaf14d2403c5b8))

## [1.17.0](https://github.com/kontourai/survey/compare/v1.16.0...v1.17.0) (2026-07-20)


### Features

* import portable extraction evidence ([6a60424](https://github.com/kontourai/survey/commit/6a604248653018db163045218ac2fb1c1359bd75))
* import portable extraction evidence ([d8e409e](https://github.com/kontourai/survey/commit/d8e409e9f26d5c679e2c5ae884d4c60640cae88e))

## [1.16.0](https://github.com/kontourai/survey/compare/v1.15.0...v1.16.0) (2026-07-18)


### Features

* **review:** could-not-confirm terminal outcome with required reason ([#155](https://github.com/kontourai/survey/issues/155)) ([2360f7b](https://github.com/kontourai/survey/commit/2360f7ba0a2b1f9b6612d85dacacb22845fd9f48)), closes [#147](https://github.com/kontourai/survey/issues/147)


### Documentation

* contract + decision records for 1.14/1.15 review-workbench changes ([#153](https://github.com/kontourai/survey/issues/153)) ([86afe49](https://github.com/kontourai/survey/commit/86afe49859ec4cc2c86f6b25ebe39c494936adc1))

## [1.15.0](https://github.com/kontourai/survey/compare/v1.14.0...v1.15.0) (2026-07-17)


### Features

* emit --k-* token defaults in host-overridable var() form ([#151](https://github.com/kontourai/survey/issues/151)) ([a2021dd](https://github.com/kontourai/survey/commit/a2021dd9914d0268837b401a579ae86446ce73ac))

## [1.14.0](https://github.com/kontourai/survey/compare/v1.13.0...v1.14.0) (2026-07-17)


### Features

* carry reviewer inline edits through the event log so replay reconstructs them ([#149](https://github.com/kontourai/survey/issues/149)) ([bb82e31](https://github.com/kontourai/survey/commit/bb82e31359303865345a737ac3eb939e397582b3))
* editable flag to disable inline proposed-value editing per item ([#148](https://github.com/kontourai/survey/issues/148)) ([34394d8](https://github.com/kontourai/survey/commit/34394d80f7e8ce36ce68c9dc608dc9c7150bef8c))

## [1.13.0](https://github.com/kontourai/survey/compare/v1.12.0...v1.13.0) (2026-07-15)


### Features

* typed proposed-value editors + validation in the review workbench ([#44](https://github.com/kontourai/survey/issues/44)) ([#145](https://github.com/kontourai/survey/issues/145)) ([734f71b](https://github.com/kontourai/survey/commit/734f71b08e53e4aa447417161936cfbc7ebeaa78))

## [1.12.0](https://github.com/kontourai/survey/compare/v1.11.0...v1.12.0) (2026-07-14)


### Features

* **review-workbench:** field-diff review UI, two-decision model, host theming ([#143](https://github.com/kontourai/survey/issues/143)) ([7602d63](https://github.com/kontourai/survey/commit/7602d63066c6e8dc295c2a8e37319912dd3103b4))

## [1.11.0](https://github.com/kontourai/survey/compare/v1.10.0...v1.11.0) (2026-07-13)


### Features

* **examples:** worked calibration→auto-accept consumer wiring ([#114](https://github.com/kontourai/survey/issues/114)/[#137](https://github.com/kontourai/survey/issues/137)) ([#142](https://github.com/kontourai/survey/issues/142)) ([02f75c3](https://github.com/kontourai/survey/commit/02f75c34ef549745a65c81bff18de1e6679c67ae))


### Documentation

* document confidence calibration and the produce-side value ([#114](https://github.com/kontourai/survey/issues/114)/[#137](https://github.com/kontourai/survey/issues/137)) ([#140](https://github.com/kontourai/survey/issues/140)) ([0e91cf6](https://github.com/kontourai/survey/commit/0e91cf603f829dd7f81a85ef1ec8184ea9c108d6))

## [1.10.0](https://github.com/kontourai/survey/compare/v1.9.0...v1.10.0) (2026-07-13)


### Features

* produce conclusionConfidence.value from empirical calibration ([#137](https://github.com/kontourai/survey/issues/137)) ([#138](https://github.com/kontourai/survey/issues/138)) ([6ce4b30](https://github.com/kontourai/survey/commit/6ce4b30d63050c1d0650e3945ee0e0b18019a57f))

## [1.9.0](https://github.com/kontourai/survey/compare/v1.8.0...v1.9.0) (2026-07-13)


### Features

* derive confidence calibration from review outcomes ([#114](https://github.com/kontourai/survey/issues/114)) ([#136](https://github.com/kontourai/survey/issues/136)) ([f467765](https://github.com/kontourai/survey/commit/f467765c343a589c48990eac30e0bb286e050e29))
* **surface:** modernize dep to 2.9 + emit conclusionConfidence.comfortZone ([#132](https://github.com/kontourai/survey/issues/132), [#133](https://github.com/kontourai/survey/issues/133)) ([#134](https://github.com/kontourai/survey/issues/134)) ([74024ba](https://github.com/kontourai/survey/commit/74024ba00fcd47230e3d9a33ae0232080401526c))

## [1.8.0](https://github.com/kontourai/survey/compare/v1.7.0...v1.8.0) (2026-07-10)


### Features

* reviewed learning-update proposal — flywheel output contract ([#115](https://github.com/kontourai/survey/issues/115)) ([#129](https://github.com/kontourai/survey/issues/129)) ([4db0881](https://github.com/kontourai/survey/commit/4db08816daa90d656a8d13e9e3d8edc133eb2c2d))

## [1.7.0](https://github.com/kontourai/survey/compare/v1.6.1...v1.7.0) (2026-07-10)


### Features

* provenance resolution axis — orthogonal (origin, resolution, authorization) ([#120](https://github.com/kontourai/survey/issues/120)) ([#126](https://github.com/kontourai/survey/issues/126)) ([757a3cb](https://github.com/kontourai/survey/commit/757a3cb7ecd1fa3513e85151dd880d889456c62c))

## [1.6.1](https://github.com/kontourai/survey/compare/v1.6.0...v1.6.1) (2026-07-10)


### Fixes

* preserve ReviewAuthorizing in canonical review proof ([#121](https://github.com/kontourai/survey/issues/121)) ([#123](https://github.com/kontourai/survey/issues/123)) ([30565f1](https://github.com/kontourai/survey/commit/30565f15ac3b999c592ca0c50f4a024ad2914239))

## [1.6.0](https://github.com/kontourai/survey/compare/v1.5.0...v1.6.0) (2026-07-03)


### Features

* **producer-profile:** unify auto-accept policy in evaluateAutoAccept ([#111](https://github.com/kontourai/survey/issues/111)) ([1ab3c41](https://github.com/kontourai/survey/commit/1ab3c41d6b9ba7ff9aab040c23c0f3a7f180a494))

## [1.5.0](https://github.com/kontourai/survey/compare/v1.4.0...v1.5.0) (2026-07-03)


### Features

* **agent-utterance:** per-target candidate sets via producer-profile core ([#106](https://github.com/kontourai/survey/issues/106)) ([b164209](https://github.com/kontourai/survey/commit/b1642093d7999e490b79e4d780e166e79c91867e))


### Refactoring

* **agent-utterance:** extract single utterance statement-record builder ([#102](https://github.com/kontourai/survey/issues/102)) ([10a25da](https://github.com/kontourai/survey/commit/10a25dabf194a6be8a97c00d2c621cee96133707))
* **observation:** deepen Observation authoring beneath the public skins ([#110](https://github.com/kontourai/survey/issues/110)) ([89a8e00](https://github.com/kontourai/survey/commit/89a8e00dca4c2e52eb8d6b476213787338c10532))
* **producer-discipline:** single authority for the review-outcome triad ([#109](https://github.com/kontourai/survey/issues/109)) ([3ec864f](https://github.com/kontourai/survey/commit/3ec864ff84d6879865a5794eca1886bb2240ed48))
* **producer-profile:** extract shared proposal-to-candidate-set core ([#104](https://github.com/kontourai/survey/issues/104)) ([5161d2b](https://github.com/kontourai/survey/commit/5161d2bee436dcb31fa8bdd6a86bda13f1e61f1d))
* **producer-profile:** share auto-accept primitives, adopt canonical ReviewItem ([#105](https://github.com/kontourai/survey/issues/105)) ([2a2e4f5](https://github.com/kontourai/survey/commit/2a2e4f5b9a38066dd35ef09b59c4e7e685bf710b))
* **review-workbench:** add currentSessionState helper for replay-or-snapshot rule ([#107](https://github.com/kontourai/survey/issues/107)) ([06aac51](https://github.com/kontourai/survey/commit/06aac51caab0952c1fc51efafff9a335abd4db9b))

## [1.4.0](https://github.com/kontourai/survey/compare/v1.3.0...v1.4.0) (2026-07-02)


### Features

* **surface:** migrate to @kontourai/surface 2.0.0 facet rename ([#100](https://github.com/kontourai/survey/issues/100)) ([b3d4658](https://github.com/kontourai/survey/commit/b3d4658e2587567e939fb6250009c52ea057cc95))

## [1.3.0](https://github.com/kontourai/survey/compare/v1.2.1...v1.3.0) (2026-07-02)


### Features

* **vocabulary:** const type parameters + upgrade guide (documented TS&gt;=5.0 types floor) ([#98](https://github.com/kontourai/survey/issues/98)) ([478da4a](https://github.com/kontourai/survey/commit/478da4a78522a4847f1be2381664e866b012a623))

## [1.2.1](https://github.com/kontourai/survey/compare/v1.2.0...v1.2.1) (2026-07-01)


### Fixes

* **deps:** bump @kontourai/surface pin to ^1.3.0 ([#96](https://github.com/kontourai/survey/issues/96)) ([2308a7a](https://github.com/kontourai/survey/commit/2308a7a3a360a030733b4823c6bb861cf7e3ce78))

## [1.2.0](https://github.com/kontourai/survey/compare/v1.1.1...v1.2.0) (2026-07-01)


### Features

* **producer-kit:** ReviewItem builder, one-call apply, vocabulary primitives, record versioning ([#94](https://github.com/kontourai/survey/issues/94)) ([8204435](https://github.com/kontourai/survey/commit/82044359cc5ab3938163ec1374f2682be51db12d))

## [1.1.1](https://github.com/kontourai/survey/compare/v1.1.0...v1.1.1) (2026-06-29)


### Fixes

* **survey:** unify the two canonicalJson implementations ([#24](https://github.com/kontourai/survey/issues/24)) ([#90](https://github.com/kontourai/survey/issues/90)) ([5a3e507](https://github.com/kontourai/survey/commit/5a3e507bc75712a2fa7230923460b3dfc4817919))

## [1.1.0](https://github.com/kontourai/survey/compare/v1.0.0...v1.1.0) (2026-06-17)


### Features

* **mcp:** serve the review card as a declared MCP Apps (SEP-1865) resource ([#87](https://github.com/kontourai/survey/issues/87)) ([b27cf19](https://github.com/kontourai/survey/commit/b27cf195e6a5a64515a07d707e6f0c2b57370f4c))
* migrate design system from console-kit to @kontourai/ui ([#83](https://github.com/kontourai/survey/issues/83)) ([af4102a](https://github.com/kontourai/survey/commit/af4102a1f8f19d5d3cf55a68a9ece77194c37d35))

## [1.0.0](https://github.com/kontourai/survey/compare/v0.8.0...v1.0.0) (2026-06-12)


### ⚠ BREAKING CHANGES

* require Node >= 22; verify on current LTS (22, 24) ([#81](https://github.com/kontourai/survey/issues/81))

### Features

* require Node &gt;= 22; verify on current LTS (22, 24) ([#81](https://github.com/kontourai/survey/issues/81)) ([8831a84](https://github.com/kontourai/survey/commit/8831a844eb98e95a840724c0ca1477b4411d836f))

## [0.8.0](https://github.com/kontourai/survey/compare/v0.7.2...v0.8.0) (2026-06-12)


### Features

* **console:** standalone review console; workbench UX polish and light mode ([#79](https://github.com/kontourai/survey/issues/79)) ([8a0091a](https://github.com/kontourai/survey/commit/8a0091a0db248c9b1353ab46126488a64c7afb1e))

## [0.7.2](https://github.com/kontourai/survey/compare/v0.7.1...v0.7.2) (2026-06-12)


### Fixes

* **ci:** author release PRs via kontour-release-bot app token ([98caaeb](https://github.com/kontourai/survey/commit/98caaeb7b29e0f7eaf92cb22253777b464265f8b))

## [0.7.1](https://github.com/kontourai/survey/compare/v0.7.0...v0.7.1) (2026-06-12)


### Fixes

* **review-workbench:** literal :host token defaults; browser integration tests for embeddable artifacts ([#76](https://github.com/kontourai/survey/issues/76)) ([d81d474](https://github.com/kontourai/survey/commit/d81d474d19f7afd19c26aa222be4632dbd6297b8))

## [0.7.0](https://github.com/kontourai/survey/compare/v0.6.0...v0.7.0) (2026-06-12)


### Features

* add oversight-quality metrics layer (EU AI Act Art. 14) ([#74](https://github.com/kontourai/survey/issues/74)) ([208304b](https://github.com/kontourai/survey/commit/208304bd9bdd76993bf16764c3e1f8b1d2a4bf37))

## [0.6.0](https://github.com/kontourai/survey/compare/v0.5.1...v0.6.0) (2026-06-12)


### Features

* **mcp:** review MCP server with interactive MCP UI review card ([#72](https://github.com/kontourai/survey/issues/72)) ([54c3e84](https://github.com/kontourai/survey/commit/54c3e8474e7a6ec3d368d95a158f54a92721dacc))

## [0.5.1](https://github.com/kontourai/survey/compare/v0.5.0...v0.5.1) (2026-06-11)


### Documentation

* AGENTS.md — small map with links for fresh agents ([#69](https://github.com/kontourai/survey/issues/69)) ([798b95e](https://github.com/kontourai/survey/commit/798b95eb55d4308bcf186df8e04e9ab280b22faf))
