import { createContext, useContext, useState } from 'react';

/**
 * App-wide "festival mode" switch. Every forecast request reads it, so flipping the
 * toggle in the header re-forecasts the dashboard and inventory statuses together.
 * Context avoids passing the flag through every component (prop drilling).
 */
const FestivalContext = createContext(null);

export function FestivalProvider({ children }) {
  const [festival, setFestival] = useState(false);
  return <FestivalContext.Provider value={{ festival, setFestival }}>{children}</FestivalContext.Provider>;
}

export function useFestival() {
  const ctx = useContext(FestivalContext);
  if (!ctx) throw new Error('useFestival must be used inside <FestivalProvider>');
  return ctx;
}
