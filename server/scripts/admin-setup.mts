/**
 * Creates the values for the admin area (email + password, no authenticator). Run once on your own computer:
 *   npm run admin:setup
 * Nothing is stored. Copy the printed lines into your server settings (.env or hosting dashboard).
 */
import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import readline from 'node:readline';

function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Mute what is typed (passwords).
      (rl as unknown as { _writeToOutput: (s: string) => void })._writeToOutput = () => undefined;
    }
    process.stdout.write(question);
    rl.question('', (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });
}

const email = (await ask('Admin email: ')).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Enter a valid email.');
const password = await ask('Admin password (min 14 characters, hidden): ', true);
const again = await ask('Repeat password: ', true);
if (password !== again) throw new Error('Passwords do not match.');
if (password.length < 14 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
  throw new Error('Use at least 14 characters with a lowercase letter, an uppercase letter, a number and a symbol.');
}

const hash = await bcrypt.hash(password, 13);
const jwtSecret = randomBytes(48).toString('base64url');

console.log(`
Add these 3 lines to server/.env (replace any old ADMIN_ lines, and delete ADMIN_TOTP_SECRET if it is there):

ADMIN_EMAIL=${email}
ADMIN_PASSWORD_HASH='${hash}'
ADMIN_JWT_SECRET=${jwtSecret}

Only a bcrypt hash of the password is stored; the password itself is never saved anywhere.
Keep the password private and do not commit .env. Then restart the server and open /admin.
`);
