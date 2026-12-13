import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import './styles/index.css';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ui';
import { ApiError } from './services/api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { installGlobalErrorReporting } from './services/reportError';
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import '@fontsource-variable/public-sans/wght.css';
import '@fontsource/libre-caslon-display/400.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource/libre-caslon-text/400-italic.css';
import '@fontsource/libre-caslon-text/700.css';

installGlobalErrorReporting();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      // Do not retry client errors (validation, auth, not found). Retry network or server hiccups once.
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      {/* One small motion bundle for the whole app. reducedMotion="user" turns movement off when the OS asks for it. */}
      <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user" transition={{ duration: 0.32, ease: [0.22, 0.8, 0.24, 1] }}>
      <ThemeProvider>
        <ToastProvider>
          <BrowserRouter>
            <AuthProvider>
              <App />
            </AuthProvider>
          </BrowserRouter>
        </ToastProvider>
      </ThemeProvider>
      </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
    </ErrorBoundary>
  </StrictMode>,
);
