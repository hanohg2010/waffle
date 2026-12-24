/* 와플가게 설정 – 모든 화면이 함께 읽어요.
   와플가게만 쓰는 Firebase 프로젝트(waffle-7ffde)예요. Nowa와는 완전히 따로예요.
   로그인 기능을 쓰지 않아서 apiKey는 자리만 채워 둔 값이에요. 이 저장소는 공개라서 비밀번호는 넣지 않아요. */
window.QUEUE_CONFIG = {
  firebase: {
    apiKey: "not-used",
    databaseURL: "https://waffle-7ffde-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "waffle-7ffde"
  },
  openUntil: "2026-12-28T00:00:00+09:00",   // 시험 운영: 이때까지는 오픈 전 잠금 없이 줄서기·주문이 돼요. 지우면 다시 12/28 아침 8시까지 잠겨요
  masterPin: ""   // 비워 두세요. 반 운영 PIN은 운영자 화면에서 정해요.
};
