# 프로젝트와 할 일 관리

`index.html`을 브라우저에서 열어 사용할 수 있는 간단한 프로젝트 관리 앱입니다. Supabase 이메일 회원가입 후 로그인하면 사용자별로 프로젝트와 할 일을 저장합니다.

## 제공 기능

- 프로젝트 이름과 설명 등록·수정·삭제
- 프로젝트별 할 일 등록·수정·삭제
- 할 일 이름, 담당자, 마감일, 진행 상태 관리
- Supabase에 사용자별로 프로젝트와 할 일을 저장
- 이메일 회원가입, 로그인, 로그아웃

## 실행

로컬에서는 `supabase-config.public.js`의 Supabase URL과 publishable key를 사용합니다. `supabase-schema.sql`을 Supabase SQL Editor에서 실행한 뒤 `index.html`을 브라우저로 열면 됩니다. 테스트 코드는 `app.test.js`에 있으며 Node.js가 설치된 환경에서 `npm test`로 실행할 수 있습니다.

## 보안

브라우저에 포함되는 것은 Supabase publishable key뿐입니다. service role key, 비밀번호, 개인 토큰은 업로드하지 마세요. Supabase SQL 정책은 로그인한 사용자가 자신의 데이터만 보도록 제한합니다.
