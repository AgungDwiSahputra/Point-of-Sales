import { useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import AuthShell from './AuthShell';
import { signInWithPassword, signUpWithPassword } from './session';

type Mode = 'signin' | 'signup';

const COPY = {
  signin: {
    title: 'Masuk ke toko Anda',
    subtitle: 'Kelola penjualan Anda di mana saja.',
    submit: 'Masuk',
    switchPrompt: 'Belum punya akun?',
    switchAction: 'Daftar',
  },
  signup: {
    title: 'Daftarkan toko baru',
    subtitle: 'Mulai kelola penjualan dalam hitungan menit.',
    submit: 'Daftar',
    switchPrompt: 'Sudah punya akun?',
    switchAction: 'Masuk',
  },
} satisfies Record<Mode, Record<string, string>>;

export default function LoginForm() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const copy = COPY[mode];

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setSubmitting(true);

    if (mode === 'signin') {
      const message = await signInWithPassword(email, password);
      setSubmitting(false);
      if (message) setError(message);
      return;
    }

    const result = await signUpWithPassword(email, password);
    setSubmitting(false);
    if (result.error) {
      setError(result.error);
    } else if (result.alreadyRegistered) {
      setError('Email ini sudah terdaftar. Silakan masuk, atau gunakan email lain.');
    } else {
      setInfo('Akun dibuat. Silakan masuk.');
      setMode('signin');
    }
  };

  const switchMode = () => {
    setMode(mode === 'signin' ? 'signup' : 'signin');
    setError(null);
    setInfo(null);
  };

  return (
    <AuthShell title={copy.title} subtitle={copy.subtitle}>
      <form class="flex flex-col gap-4" onSubmit={submit}>
        <TextField
          label="Email"
          type="email"
          autocomplete="email"
          required
          value={email}
          onValue={setEmail}
          placeholder="nama@tokoanda.com"
        />
        <TextField
          label="Password"
          type={showPassword ? 'text' : 'password'}
          autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
          required
          minLength={6}
          value={password}
          onValue={setPassword}
          placeholder="Minimal 6 karakter"
        />
        <label class="-my-2 flex min-h-11 items-center gap-2 self-start text-sm text-tag-gray-fg">
          <input
            type="checkbox"
            checked={showPassword}
            onChange={(e) => setShowPassword(e.currentTarget.checked)}
            class="size-4 accent-accent"
          />
          Tampilkan password
        </label>
        {error && <Alert tone="error">{error}</Alert>}
        {info && <Alert tone="success">{info}</Alert>}
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? 'Memproses...' : copy.submit}
        </Button>
      </form>

      <p class="mt-4 text-center text-sm text-ink-muted">
        {copy.switchPrompt}
        <Button variant="link" size="sm" onClick={switchMode}>
          {copy.switchAction}
        </Button>
      </p>
    </AuthShell>
  );
}
