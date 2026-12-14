/* 하프물범 와플가게 설정 – 모든 화면이 함께 읽어요.
   Firebase는 Nowa와 같은 프로젝트를 쓰지만, 데이터는 'waffle/' 아래에만 따로 저장돼요.
   이 저장소는 공개라서 여기에는 비밀번호를 넣지 않아요. 운영 PIN은 운영자 화면에서 처음 들어갈 때 정해요. */
window.QUEUE_CONFIG = {
  firebase: {
    apiKey: "AIzaSyCceRXi7-heZYP7A4Z6D2gvW4FLl0i6kdg",
    authDomain: "festival-queue-17574.firebaseapp.com",
    databaseURL: "https://festival-queue-17574-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "festival-queue-17574",
    appId: "1:866737555459:web:500ad5549f34f894b6a636"
  },
  masterPin: ""   // 비워 두세요. 반 운영 PIN은 운영자 화면에서 정해요.
};
