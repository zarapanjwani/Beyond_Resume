/**
 * Password rules (PRD 7.1). The same rules run on the client for live feedback;
 * the server is authoritative.
 */
export const COMMON_PASSWORDS = new Set(
  `password,password1,password123,passw0rd,p@ssw0rd,p@ssword1,12345678,123456789,1234567890,qwerty123,qwertyuiop,qwerty12,
  1q2w3e4r,1q2w3e4r5t,iloveyou,admin123,admin@123,welcome1,welcome123,letmein1,letmein123,monkey123,dragon123,football1,
  baseball1,sunshine1,princess1,superman1,batman123,trustno1,abc12345,abcd1234,abc123456,asdfghjkl,asdf1234,zxcvbnm1,
  qazwsx123,changeme,changeme1,default123,test1234,test12345,testing123,user1234,login123,master123,shadow123,michael1,
  jennifer1,jordan23,hunter123,access123,flower123,hello123,hello1234,freedom1,whatever1,starwars1,computer1,internet1,
  samsung1,india123,india@123,india1234,mumbai123,delhi123,krishna123,ganesh123,shiva123,sachin10,cricket1,cricket123,
  rahul123,priya123,amit1234,welcome@123,pass1234,pass@123,pass@1234,password@1,password@123,password!1,passw0rd1,
  qwerty@123,qwerty1234,secret123,summer2020,summer2021,summer2022,winter2020,winter2021,winter2022,spring2021,
  iloveyou1,iloveyou2,loveyou123,mypassword1,mypassword,newpassword1,student123,college123,career123,job12345,
  admin1234,root1234,guest1234,12345678a,a1234567,a12345678,aa123456,11111111,00000000,88888888`
    .split(/[\s,]+/)
    .filter(Boolean)
    .map((p) => p.toLowerCase()),
);

export type PasswordContext = { name?: string; email?: string };

export type PasswordCheck = { id: string; ok: boolean; message: string };

export function checkPasswordRules(password: string, ctx: PasswordContext = {}): PasswordCheck[] {
  const lower = password.toLowerCase();
  const emailPart = (ctx.email ?? '').split('@')[0]?.toLowerCase() ?? '';
  const nameParts = (ctx.name ?? '')
    .toLowerCase()
    .split(/[\s.'-]+/)
    .filter((p) => p.length >= 3);
  const fullName = (ctx.name ?? '').toLowerCase().replace(/\s+/g, '');

  const containsEmailPart = emailPart.length >= 3 && lower.includes(emailPart);
  const containsName = (fullName.length >= 3 && lower.includes(fullName)) || nameParts.some((p) => lower.includes(p));

  return [
    { id: 'length', ok: password.length >= 8 && password.length <= 64, message: '8 to 64 characters' },
    { id: 'upper', ok: /[A-Z]/.test(password), message: 'One uppercase letter' },
    { id: 'lower', ok: /[a-z]/.test(password), message: 'One lowercase letter' },
    { id: 'number', ok: /\d/.test(password), message: 'One number' },
    { id: 'special', ok: /[^A-Za-z0-9\s]/.test(password), message: 'One special character' },
    { id: 'nospace', ok: !/\s/.test(password), message: 'No spaces' },
    { id: 'personal', ok: !containsEmailPart && !containsName, message: 'Must not contain your name or email' },
    { id: 'common', ok: !COMMON_PASSWORDS.has(lower), message: 'Must not be a very common password' },
  ];
}

export function failedPasswordRules(password: string, ctx: PasswordContext = {}): string[] {
  return checkPasswordRules(password, ctx)
    .filter((c) => !c.ok)
    .map((c) => c.message);
}
