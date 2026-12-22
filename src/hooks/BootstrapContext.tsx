import { createContext, useContext } from 'react';

interface BootstrapContextValue {
  retryBootstrap: () => void;
}

const BootstrapContext = createContext<BootstrapContextValue>({
  retryBootstrap: () => undefined,
});

export const BootstrapProvider = BootstrapContext.Provider;

export const useBootstrapRecovery = (): BootstrapContextValue =>
  useContext(BootstrapContext);
