import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import {LazyMotion, domAnimation} from 'motion/react';
import {AuthProvider} from './contexts/AuthContext.tsx';
import {AppProvider} from './contexts/AppProvider.tsx';
import {isInternalAdmin} from './utils/activeCompany.ts';
import AppRouter from './AppRouter.tsx';
import './index.css';

const Provider = isInternalAdmin() ? AppProvider : AuthProvider;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LazyMotion features={domAnimation} strict>
      <BrowserRouter>
        <Provider>
          <AppRouter />
        </Provider>
      </BrowserRouter>
    </LazyMotion>
  </StrictMode>,
);
