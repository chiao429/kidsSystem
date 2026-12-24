import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './modules/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}', '../../packages/registration-core/src/**/*.{ts,tsx}'],
  theme: { extend: {} },
  plugins: [],
};
export default config;
