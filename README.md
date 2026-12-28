**[♟️ 양성훈 체스 바로 플레이하기](https://chessweb-vpgk.onrender.com/)**

# ♟️ ChessWebProject

웹 브라우저에서 실시간 2인 멀티플레이어 체스 게임을 구현하는 프로젝트입니다.

---

## 📋 프로젝트 개요

| 항목 | 내용 |
|------|------|
| 플랫폼 | 웹 브라우저 (PC / 모바일) |
| 플레이어 | 2인 실시간 대전 |
| 통신 방식 | WebSocket (실시간 양방향 통신) |
| 목표 | 별도 설치 없이 링크 하나로 체스 대전 |

---

## 🛠️ 기술 스택

### Frontend
- **HTML5 / CSS3** — 체스 보드 UI 및 반응형 레이아웃
- **JavaScript (Vanilla JS)** — 게임 로직 및 이벤트 처리
- **Canvas API 또는 CSS Grid** — 체스 보드 렌더링

### Backend
- **Node.js** — 서버 런타임
- **Express.js** — HTTP 서버 및 라우팅
- **Socket.IO** — WebSocket 기반 실시간 통신

### 배포
- **GitHub Pages** (Frontend) 또는 **Render / Railway** (Full-stack)

---

## 🗂️ 폴더 구조

```
ChessWebProject/
├── client/
│   ├── index.html          # 메인 HTML 페이지
│   ├── style.css           # 체스 보드 및 UI 스타일
│   ├── chess.js            # 체스 게임 로직
│   └── socket.js           # 소켓 통신 클라이언트
├── server/
│   ├── server.js           # Express + Socket.IO 서버
│   ├── gameManager.js      # 게임 방 및 상태 관리
│   └── chessEngine.js      # 서버 측 규칙 검증
├── package.json
└── README.md
```

---

## 🚀 개발 단계별 로드맵

### ✅ Step 1. 프로젝트 초기 세팅
- [ ] Node.js 프로젝트 초기화 (`npm init`)
- [ ] 필요 패키지 설치 (`express`, `socket.io`)
- [ ] 기본 폴더 구조 생성
- [ ] GitHub 저장소 연결

### ✅ Step 2. 체스 보드 UI 구현 (Frontend)
- [ ] 8×8 체스 보드 HTML/CSS 구현
- [ ] 흰색/검은색 칸 색상 구분
- [ ] 체스 기물(폰, 룩, 나이트, 비숍, 퀸, 킹) 이미지 또는 유니코드 문자 렌더링
- [ ] 기물 선택 및 이동 가능 위치 하이라이트 표시

### ✅ Step 3. 체스 게임 로직 구현
- [ ] 기물별 이동 규칙 구현
  - [ ] 폰 (Pawn) — 전진, 첫 수 2칸, 대각선 공격, 앙파상
  - [ ] 룩 (Rook) — 직선 이동
  - [ ] 나이트 (Knight) — L자 이동
  - [ ] 비숍 (Bishop) — 대각선 이동
  - [ ] 퀸 (Queen) — 직선 + 대각선
  - [ ] 킹 (King) — 1칸 이동, 캐슬링
- [ ] 체크(Check) 감지
- [ ] 체크메이트(Checkmate) 감지
- [ ] 스테일메이트(Stalemate) 감지
- [ ] 턴(차례) 관리

### ✅ Step 4. 서버 구축 (Backend)
- [ ] Express 서버 기본 세팅
- [ ] Socket.IO 서버 연결
- [ ] 게임 방(Room) 생성 및 참여 로직
- [ ] 두 플레이어 매칭 시스템

### ✅ Step 5. 실시간 멀티플레이어 연동
- [ ] 클라이언트-서버 소켓 이벤트 설계
  - `join_room` — 방 참여
  - `move_piece` — 기물 이동 전송
  - `game_update` — 상대방에게 상태 동기화
  - `game_over` — 게임 종료 알림
- [ ] 플레이어 색상(흰/검) 랜덤 배정
- [ ] 상대방 이동 실시간 반영

### ✅ Step 6. UI/UX 개선
- [ ] 이동 기록(Move History) 표시
- [ ] 남은 시간 타이머 추가 (선택)
- [ ] 게임 재시작 기능
- [ ] 기물 잡힘 표시
- [ ] 반응형 디자인 (모바일 지원)

### ✅ Step 7. 배포
- [ ] 환경 변수 설정 (`.env`)
- [ ] 서버 배포 (Render / Railway / Heroku)
- [ ] 도메인 연결 (선택)
- [ ] HTTPS 설정

---

## ⚙️ 실행 방법

### 로컬 개발 환경

```bash
# 저장소 클론
git clone https://github.com/tjdgns0618/ChessWebProject.git
cd ChessWebProject

# 패키지 설치
npm install

# 서버 실행
node server/server.js
```

브라우저에서 `http://localhost:3000` 접속 후 두 개의 탭(또는 기기)을 열어 대전하세요.

---

## 🎮 게임 플레이 방법

1. 접속 후 **방 만들기** 또는 **방 참가** 선택
2. 친구에게 방 코드 공유
3. 두 명이 입장하면 자동으로 게임 시작
4. 흰색이 먼저 시작, 번갈아 가며 기물 이동
5. 상대방 킹을 체크메이트하면 승리!

---

## 📅 개발 일정 (예정)

| 단계 | 기간 | 내용 |
|------|------|------|
| Step 1~2 | 1주차 | 환경 세팅 + 보드 UI |
| Step 3 | 2~3주차 | 게임 로직 구현 |
| Step 4~5 | 4주차 | 서버 + 멀티플레이어 |
| Step 6~7 | 5주차 | UI 개선 + 배포 |

---

## 📝 라이선스

MIT License
