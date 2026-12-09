# Fog Mailboat · Season 5 1등 전략 검토 (2026-12-09 작성)

## 결론 3줄

1. **지금 상태로 내면 1등은커녕 순위권 밖이다.** 공식 필수 요건 중 Sepolia 배포, 3분 영상, X 글이 아직 없다. 독립 심사 1차는 "현재 그대로면 28~40위, 실격 가능"으로 봤다. 세 가지 모두 JD 단계(테스트 지갑 펀딩, 본인 목소리 녹화, 게시)로만 풀린다.
2. **가장 큰 약점이던 "재미"를 보강해 배포했다.** 한 번 고르고 끝나는 동전 던지기를 5구간 밀어붙이기 항해(소나 3회 제한, 블라인드 2배, 안개 적중 시 미입항 화물 전부 침몰, 입항 결정)로 바꿨다. 컨트랙트 테스트 11개와 프런트 테스트 13개가 통과하고, 데모 사이트에도 반영했다.
3. **1등 가능성은 낮다.** 독립 심사 2차는 "배포·영상을 끝내도 10~18위, 디자인 변경 없이 3위 안은 어렵다"고 봤다. 핵심 약점은 1인용 랜덤 게임이라 FHE 없이 공개 난수로도 같은 게임을 만들 수 있다는 점이다. 이를 푸는 "공유 안개" 구조 변경(1.5~2일)은 JD 펀딩 시점에 따라 결정해야 한다(6절).

---

## 1. 공식 요강 (원문 인용, 2026-12-09 확인)

출처: https://www.zama.org/post/zama-developer-program-mainnet-season-5-confidential-gaming (게시 2026-11-09), 접수 폼 https://forms.zama.org/zama-developer-program-mainnet-season-5-confidential-gaming

**마감:** "Applications close on December 14, 2026 (23:59 AOE)." AoE는 UTC-12이므로 **2026-12-15 (화) 20:59 KST**다.

**상금:** "5,000 cUSDT in total, distributed across up to 3 winners. 1st place: 2,500 cUSDT. 2nd place: 1,500 cUSDT. 3rd place: 1,000 cUSDT. Distribution may be adjusted based on the quality of submissions."

**주최 측 우선순위(가장 중요한 문장):** "This season challenges developers to build a game that only works because its state can stay encrypted, and that people actually want to play. **FHE working is the entry ticket, not the goal: we are looking for games that are fun.**"

### 심사 기준 (배점 비공개, 원문)

공식 페이지에 항목별 배점은 없다(미확인이 아니라 비공개). 본문은 "This bounty is judged on gameplay, confidentiality design, fairness, code quality, and how meaningfully confidentiality shapes the game."라고 쓴다.

| 항목 | 원문 |
|---|---|
| Gameplay and UX | "Is the game fun and intuitive? Does it make working with encrypted state feel simple?" |
| Confidentiality design | "What stays encrypted, and does it matter? Would the game break if the state were public?" |
| Fairness | "Where the game involves chance, is randomness generated onchain and can players verify the outcome?" |
| Functionality | "Does the game work end-to-end on Sepolia? Can a full round be played and verified?" |
| Demo quality | "How effectively does the 3-minute video communicate the game?" |
| Code quality | "Is the code clean, well-tested, and documented?" |

### 제출 요건 대비 현황

| 요건 (원문) | 현황 |
|---|---|
| "Smart contract and frontend" | 있음 |
| "deployed on Sepolia testnet" / 폼: "A functioning game built on the Zama Protocol and deployed on Sepolia testnet" | **없음.** `deployments/`가 비어 있고 키도 없다. JD 펀딩이 필요하다 |
| 폼: "Working demo deployed on a website" | 있음(https://fog-mailboat.vercel.app). 다만 Sepolia 주소가 없어 지금은 시뮬레이션만 된다 |
| "Clear documentation" | 있음(README, 이번에 항해 규칙 반영) |
| "3-minute video pitch (real-person pitch only; AI-generated video or voice will not be considered)" | **없음.** 대본만 있다(`docs/PITCH_SCRIPT.md`) |
| "X post introducing the project" / 폼: "A thread or article published on X" | **없음.** 초안만 있다(`docs/X_THREAD_DRAFT.md`) |
| 폼 추가 항목 | 이메일, GitHub, X, LinkedIn, 팀원 정보, 컨트랙트·프런트 저장소 URL, 개발 경험 피드백(서술) |

### ElevenLabs 본인 목소리 사용 여부: **불가**

- 요강 원문: "3-minute video pitch (real-person pitch only; AI-generated video or voice will not be considered)"
- 폼 원문: "A 3-minute video demo to pitch the project (Real-person pitch only. AI-generated video or voice will not be considered.)"
- 판단: ElevenLabs로 만든 음성은 JD 목소리를 학습했더라도 문장을 AI가 합성한 "AI-generated voice"다. 규정은 목소리의 주인이 아니라 생성 방식을 본다. 쓰면 "will not be considered", 즉 심사 제외 사유가 된다. **JD가 직접 읽어 녹음해야 한다.** 대본은 짧은 문장과 발음 안내로 다시 썼다.

---

## 2. 과거 수상작과 현재 경쟁작

### 과거 수상작 (같은 주최사)

같은 시리즈(Developer Program Mainnet)에 게임 전용 트랙은 이번이 처음이다. 그래서 게임 수상작은 이전 Bounty Program과 Builder Track에서 가져왔다.

| 작품 | 대회·순위 | 무엇 | 주최 측 평가(원문) / 선정 이유 |
|---|---|---|---|
| Encrypted Wordle (Kroist) | Zama Bounty Program Season 5 (2023), fhEVM "Create an on-chain game that keeps private states hidden", 1위 | 정답 단어를 암호화한 워들 | 심사평 원문은 미확인. Zama가 우승작으로 튜토리얼 블로그를 따로 냈다("Build an Encrypted Wordle Game Onchain using FHE and Zama's fhEVM"). 누구나 아는 규칙에 비밀이 핵심인 게임이었다 |
| ZAMA-handcricket (Aditya-Chaurasia11) | 같은 대회 2위 | 핸드 크리켓 | 심사평 미확인 |
| FRAMED (Joeyiny) | 같은 대회 3위 | 추측 게임 | 심사평 미확인 |
| Cipher21 | Mainnet Season 2 Builder Track 수상(2026-05-28 발표) | FHE 블랙잭 | "Every card is encrypted onchain, and only the player can decrypt their own hand, while the smart contract deals, scores, and settles without ever seeing the cards in the clear. It is a clean demonstration that provably fair gaming and hidden information are no longer mutually exclusive." |
| UpDown60 | Developer Program 2025-12 Builder Track 수상 | BTC 상승·하락 비공개 베팅 | 한 줄 소개만 공개("Privacy-preserving BTC up/down betting DApp"). 심사평 미확인 |
| Confidential Safe Wallet / Ghostlend | Mainnet Season 3 Builder 1·2위 (게임 아님, 대체 참고) | 멀티시그, 대출 | Ghostlend 평에 "Live on Sepolia"를 따로 적었다. 실제 배포를 가산점처럼 언급한다 |

출처: zama.org 시즌 1·2·3 수상 발표, github.com/zama-ai/bounty-program README, community.zama.org "Zama Developer Program - December 2025 Winners". Season 4(PoolTogether 바운티) 수상 발표는 찾지 못했다(미확인).

**수상작 패턴:** (1) 누구나 아는 장르(워들, 블랙잭)에 "비밀이 없으면 성립하지 않는다"는 한 문장이 붙는다. (2) 발표문마다 Prototype URL과 저장소를 붙이고, 실제 배포를 언급한다. (3) 피칭 영상 심사평은 공개된 것이 없다(미확인).

### 현재 공개된 Season 5 경쟁작 (2026-12-09 기준)

community.zama.org 소개글 7개와 GitHub에서 11월 8일 이후 생성된 게임 저장소 약 35개를 찾았다. 실제 제출 수는 비공개라 미확인이다.

| 작품 | 장르 | 눈에 띄는 점 |
|---|---|---|
| Blind Cup | 라이어스 다이스 | Sepolia 실배포, 2:29 영상, 습관과 "텔"이 있는 하우스 봇, 친구 초대, cUSDT 비밀 판돈. 현재 가장 강해 보인다 |
| Kryphochroma | 크레이지 에이트식 카드 | 세션 키로 지갑 팝업 없음, 지갑 없이 플레이 가능, 2:27 영상, veil/spyglass/sonar 메카닉 |
| Smuggler vs Customs (Sirenamc) | 2인 블러핑 | Sepolia에서 솔로 6라운드 160초 완주 |
| Fog of FHE | 비동기 병력 배치 전략 | 랭크 9단계, 메달 13종, 봇. 이름에 "Fog"가 겹친다 |
| Stoneface, CipherRiver | FHE 홀덤 | 포커 |
| Howl | 15인 늑대인간 | |
| Shadow Fleet, Sealed Fleet, Cipher Fleet | 배틀십 | 세 팀 이상 |
| Cipher Mines | 밀어붙이기 지뢰찾기 | 우리 새 메카닉과 장르가 겹친다 |
| Vault Heist, Snitch, Veilborn, Deep Secret, Under the Table 등 | 다양 | |

---

## 3. 항목별 점수 (0~10)

두 번 모두 서로 다른 새 하위 에이전트가, 내 결론 없이 공식 기준·저장소·데모·벤치마크만 받고 채점했다.

| 항목 | 전 (1차, 구현 전) | 후 (2차, 구현 후) | JD 단계 완료 시 (2차 추정) | 근거 |
|---|---:|---:|---:|---|
| Gameplay & UX | 3 | 4 | 4 | 5구간 항해·소나 자원·입항 결정으로 +1. 여전히 4칸 판, 팝업 최대 16회, 상대 없음 |
| Confidentiality design | 4 | 4 | 4 | 변화 없음. 아래 "공개 난수 두 번" 지적 참고 |
| Fairness | 6 | 6 | 6 | 온체인 난수, 커밋 후 공개, `checkSignatures`. 고착 지적은 2차 이후 `abandonRound`로 해소 |
| Functionality | 2 | 2 | 7 | Sepolia 미배포. 배포·실증하면 7 |
| Demo quality | 0 | 0 | 6 | 영상 없음. 대본(약 2:30)은 촘촘하다는 평가 |
| Code quality | 6 | 7 | 7 | 테스트 8 → 12(컨트랙트), 프런트 13, 문서·불변식 표. 감점: `App.tsx` 1,400줄 단일 파일 |
| **예상 순위(약 40개 중)** | 28~40위 | 30~40위(요건 미충족) | **10~18위** | 2차: "디자인 변경 없이는 3위 안 어려움" |

솔직한 해석: 내가 한 구현은 재미와 코드 점수를 1점씩 올렸다. 순위를 가르는 것은 여전히 JD 단계(배포·영상)와 기밀성 설계다.

### 왜 1등이 아닌가

1. 필수 요건 셋(Sepolia, 영상, X 글)이 비어 있다. 이 상태로는 심사 대상이 되기도 어렵다.
2. 1인용 게임이다. 블러핑·대전 작품은 "상대가 내 정보를 모른다"는 이유로 FHE가 게임을 직접 만든다. 우리는 "하우스도 모른다"까지다.
3. 한 구간에 지갑 팝업이 최대 4번(거래 3 + 서명 1)이다. Kryphochroma는 팝업이 없다.
4. 실제 Sepolia relayer 경로(userDecrypt, publicDecrypt)를 한 번도 끝까지 돌려 본 적이 없다. 영상 녹화 당일에 처음 막힐 수 있다.

---

## 4. 전략 선택

| 안 | 내용 | 판단 |
|---|---|---|
| A. 다듬기만 | 배포, 영상, X 글만 처리 | **필수.** 다만 이것만으로는 재미 점수가 3점대라 상위 3 진입이 어렵다 |
| B. 결정적 기능: 밀어붙이기 항해 | 5구간, 소나 3회, 블라인드 2배, 침몰, 입항 | **선택·구현 완료.** 컨트랙트 상태 몇 개로 매 구간 결정이 생긴다. 아직 미배포라 재배포 비용이 없다 |
| C. 2인 비동기 "Fog Keeper" | 상대가 안개 위치를 암호화 입력으로 숨긴다 | 보류. 기밀성 점수는 가장 크게 오르지만, 프런트 암호화 입력을 Sepolia에서 검증한 적이 없고 심사위원이 지갑 2개를 써야 한다. 2일 이상 걸리고 배포 전 위험이 크다 |
| D. cUSDT 판돈 | ERC-7984로 항해에 비밀 판돈 | 버림. 토큰 연동과 테스트 토큰 확보가 필요하고, Blind Cup이 이미 한다 |
| E. 세션 키로 팝업 제거 | EIP-712 세션 키 릴레이 | 버림. 컨트랙트 전면 수정이다. 남은 기간에 배포·영상과 동시 진행은 무리다 |
| F. 서사 재구성 | 피칭을 "재미 → 규칙 → 실플레이 → 왜 FHE → 검증" 순으로 | **선택·완료.** 비용 0, 데모 점수 직결 |

### 업그레이드 표 (시간당 점수 상승순)

| # | 항목 | 기대 상승 | 시간 | 위험 | JD 필요 | 상태 |
|---|---|---|---|---|---|---|
| 1 | Sepolia 배포 + CLI 실증(`playtest:sepolia`) | Functionality +5~6 | 30분 | relayer 지연 | **펀딩** | 미완료(스크립트 준비 완료) |
| 2 | 3분 영상 녹화 | Demo 0 → 6~8 | 2~3시간 | 발음, 실제 대기 | **녹화** | 미완료(대본 완료) |
| 3 | X 스레드 게시 | 요건 충족 | 20분 | 없음 | **게시** | 미완료(초안·길이 검사 완료) |
| 4 | 피칭 대본 재작성 | Demo +1~2 | 1시간 | 없음 | 아니오 | 완료 |
| 5 | 항해 밀어붙이기 레이어 | Gameplay +2~3, Code +1 | 반나절 | 밸런스 | 아니오 | 완료 |
| 6 | EV 표시 제거, 블라인드 감사식 ×2, 빈 화물 침몰 문구 | Gameplay +0.5 | 1시간 | 없음 | 아니오 | 완료 |
| 7 | relayer를 공개 RPC로 읽게 변경 | Functionality 위험 감소 | 10분 | 없음 | 아니오 | 완료 |
| 8 | Sepolia 주소를 Vercel 환경변수에 넣고 재배포 | Functionality +1 | 10분 | 없음 | 주소만 있으면 대행 가능 | 미완료 |
| 8b | commit 전 고착 탈출 `abandonRound` | Fairness·Functionality 위험 감소 | 1시간 | 없음 | 아니오 | 완료(2차 심사 반영) |
| 8c | 대본·X 글에서 commit-reveal 허수아비 논증 제거 | 신뢰도 | 10분 | 없음 | 아니오 | 완료(2차 심사 반영) |
| 9a | 공유 안개(Shared Tide) 구조 변경 | Confidentiality +3~4 (추정) | 1.5~2일 | 중간~큼 | 결정 필요 | 미착수 |
| 9 | 2인 Fog Keeper | Confidentiality +2 | 2일+ | 큼 | 아니오 | 보류 |
| 10 | 세션 키 | UX +1~2 | 2일+ | 큼 | 아니오 | 버림 |

구현 커밋: `5f4798d`(컨트랙트 항해 레이어·Sepolia 스크립트), `3471579`(프런트 항해 UI), `81bf01b`(README·대본·X 스레드), 이후 `abandonRound`·대본 정정·이 문서 커밋. origin/main에 fast-forward로 푸시했고, Vercel 프로덕션도 다시 배포했다.

---

## 5. 독립 심사 지적과 처리

### 1차 (구현 전, 결론 미제공)

| 지적 | 처리 |
|---|---|
| Sepolia 미배포로 진입권 자체가 없음 | 수용. 배포·실증 스크립트(`preflight:sepolia`, `playtest:sepolia`) 준비. 펀딩은 JD 몫 |
| 영상·X 글 없음 | 수용. 대본·스레드 재작성. 녹화·게시는 JD 몫 |
| 재미 없음, 화면이 정답(EV)을 알려 줌 | 수용. 5구간 항해 도입, EV 표시 제거 |
| 1인용이라 비공개 단서가 의미 약함 | 부분 수용. "하우스도 모른다"를 대본에 넣음. 2인 모드는 위험 때문에 보류 |
| 시뮬레이션 해시가 진짜처럼 보임, 라운드 고착 가능성 | 부분 수용. 영수증은 이미 "sim" 라벨과 "SIMULATION PREVIEW" 배지가 있다. 고착은 `commitRoute` 뒤 KMS가 계속 죽어 있을 때만 생기고, 누구나 나중에 reveal할 수 있어 별도 탈출 함수는 넣지 않음 |

### 2차 (구현 후, 다른 새 에이전트)

| 지적 | 처리 |
|---|---|
| **"공개되면 깨지나?"에 실패한다.** 1인용 균등 난수라서 공개 난수 두 번(반쪽 비트 먼저, 경로 커밋 뒤 나머지 추첨)이나 커밋 뒤 VRF로 같은 확률을 낼 수 있다. README·대본의 "commit-reveal이면 하우스가 안다"는 허수아비 논증이다 | **수용(가장 중요).** 대본과 X 글에서 commit-reveal 문장을 지우고, 사실만 남겼다("자기 거래 안에서 뽑고, 오라클도 신뢰할 하우스도 없다"). 근본 해결은 구조 변경이라 아래 "남은 결정"으로 올림 |
| 사람 사이에 숨긴 정보가 없다 | 수용. 같은 근본 문제. 아래 남은 결정 |
| 배포·영상·X 글 없음 | 수용. JD 단계 |
| 재미가 얇다. 소나 3구간 안전 후 입항이 손으로 풀리는 최적 전략 | 부분 수용. 맞는 지적이다. 다만 남은 기간에 밸런스를 다시 짜는 것보다 구조 변경(공유 안개)이 같은 문제를 함께 푼다 |
| 구간마다 지갑 팝업과 relayer 대기 | 수용, 미구현. 세션 키·자동 reveal은 2일+ 작업이고 배포 전 위험이 커서 버림 |
| commit 전 라운드 고착 | **수용·구현.** `abandonRound()` 추가(commit 전만, 미입항 화물 전부 상실이라 나쁜 단서를 보고 도망쳐도 이득이 없음). 테스트 1개, 프런트 "Abandon this leg" 링크 |
| 새 지갑이면 새 항해라 리더보드가 시빌에 열려 있다 | 기록만. 테스트넷 게임 리더보드라 수용 가능한 위험 |
| WIN_STRATEGY.md를 못 찾았다 | 2차 에이전트가 문서를 읽기 전에 커밋하지 않아 생긴 일이다. 전략 공격 단계는 2차의 "5일 계획"으로 대신했다. 그 계획 중 Day 1(배포·실증·고착 해소)과 Day 4(VRF 대안을 정직하게 다루기)는 반영했다. Day 2(사람 사이 비밀)는 남은 결정이다 |

### 남은 결정: 기밀성 설계를 고칠 것인가 (조정자·JD 판단 필요)

2차 지적 1·2를 근본적으로 푸는 가장 싼 안은 **"공유 안개(Shared Tide)"**다.

- 일정 시간(예: 10분) 동안 모든 선장이 **같은 암호화 안개**를 향해 출항한다. 각자 쓴 소나 답은 자기만 읽는다.
- 소나 답이 공개되면 경쟁자가 내 핑을 공짜로 얻는다. 그래서 공유 비밀에 개인별 비공개 질의를 하는 구조는 공개 난수로 대체할 수 없다. 이 구조에서는 FHE가 꼭 필요해진다.
- 대가: 안개 공개를 조수(tide)가 끝난 뒤로 미뤄야 한다. 그래서 한 구간에 대기가 생기고, 프런트 흐름·테스트·대본을 다시 짜야 한다. 예상 1.5~2일이다. 12/11~13 녹화 일정과 겹친다.
- 내 권고: **JD가 12/10에 Sepolia 펀딩을 마친다면 진행할 가치가 있다**(3위 안 가능성을 실제로 올리는 유일한 항목). 펀딩이 늦어지면 하지 말고, 지금 버전을 배포·녹화하는 데 집중한다. 배포 검증 없는 구조 변경은 Functionality 0점 위험이 더 크다.

---

## 6. JD가 직접 할 일 (KST)

| 순서 | 할 일 | 권장 마감 (KST) | 비고 |
|---|---|---|---|
| 1 | Sepolia **테스트 전용** 지갑을 만들고 Sepolia ETH 0.02 이상 받기 | **12/10 (목) 오전** | 2026-12-09 측정 가스비는 약 0.0002 gwei라 배포+3구간에 0.00001 ETH도 안 든다. 0.02는 가스 급등 대비 여유 |
| 2 | `cp .env.example .env` 후 `DEPLOYER_PRIVATE_KEY`(테스트 지갑) 입력. 저장소에 커밋 금지 | 12/10 | `ETHERSCAN_API_KEY`는 verify용, 선택 |
| 3 | `npm run preflight:sepolia` → `npm run deploy:sepolia` → `npm run playtest:sepolia` | 12/10 | 실제 relayer·KMS로 한 구간을 끝까지 돌리고 tx 링크를 `deployments/sepolia-playtest.json`에 남긴다. 실패하면 오류 그대로 조정자에게 |
| 4 | 컨트랙트 주소를 Vercel `VITE_CONTRACT_ADDRESS`로 넣고 재배포 | 12/10 | 주소만 주면 작업자가 대행 가능(`vercel --prod`) |
| 5 | 브라우저 MetaMask로 Sepolia Live 모드에서 한 항해를 끝까지 플레이 | 12/10~11 | 녹화 전 리허설. 지갑 RPC 문제가 생기면 공개 RPC로 이미 우회해 둠 |
| 6 | (선택) 공유 안개 구조 변경 진행 여부 결정 | **12/10** | 위 "남은 결정" |
| 7 | `docs/PITCH_SCRIPT.md`대로 **본인 목소리**로 녹화, 2:30~2:45로 편집 | 12/11~13 | ElevenLabs 등 AI 음성 금지(규정 원문 위) |
| 8 | X 스레드 게시(영상은 첫 글에 첨부), 자리표시자 교체 | 12/13~14 | `node scripts/check-thread-length.mjs`로 길이 확인 |
| 9 | 접수 폼 제출 | **12/14 (일) 중 권장**, 최종 마감 **12/15 (화) 20:59** | 저장소 URL은 컨트랙트·프런트 모두 https://github.com/f-lab-jd/fog-mailboat. 피드백 문항 서술 필요 |

## 7. 남은 위험

1. **실제 Sepolia relayer 경로를 한 번도 끝까지 돌리지 않았다.** userDecrypt·publicDecrypt가 녹화 당일 처음 실패할 수 있다. 3번 단계를 녹화 이틀 전에 끝내야 한다.
2. **기밀성 설계 약점(공개 난수로 대체 가능)**은 대본 수정으로 감추지 않았고 그대로 남아 있다. 까다로운 심사위원은 짚을 것이다.
3. 구간마다 지갑 팝업 최대 4회. 영상은 대기 구간을 잘라 쓰면 되지만, 직접 해 보는 심사위원은 피로를 느낀다.
4. 경쟁작 이름 겹침: "Fog of FHE"(포럼 공개작)와 "Fog"가 겹친다. 이름을 바꿀 정도는 아니다.
5. "Cipher Mines" 등 밀어붙이기 장르와 겹친다. 차별점은 소나 자원 관리와 입항 결정이다.
6. 제출 수와 경쟁작 실제 품질 다수는 미확인이다(공개 저장소·포럼 글 기준 추정).
