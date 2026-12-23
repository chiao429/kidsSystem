import { Alert, BrandFooter } from '@kids/ui';
import { LoginForm } from '@kids/ui/client';
import { loginWithForm, redirectIfLoggedIn, safeNext, type LoginState } from '@kids/auth/next';

/** 所有同工系統共用的登入頁：任何有效帳號皆可，各頁面再自己檢查權限 */
async function login(_: LoginState, formData: FormData) {
  'use server';
  return loginWithForm(formData, null, '/staff');
}

export default function LoginPage({ searchParams }: { searchParams: { next?: string; changed?: string } }) {
  const next = safeNext(searchParams.next);
  redirectIfLoggedIn(null, next || '/staff');
  return (
    <div style={{ ['--brand' as string]: '#315bc7' }} className="flex min-h-screen flex-col px-4">
      {searchParams.changed && (
        <div className="mx-auto mt-6 max-w-sm">
          <Alert tone="green">密碼已更新，請用新密碼重新登入</Alert>
        </div>
      )}
      <LoginForm title="同工登入" action={login} next={next} />
      <BrandFooter className="mt-auto" />
    </div>
  );
}
