import React, {createContext, useContext} from 'react';
import {mobileColors, mobilePalette, type MobilePalette} from './index';

const MobileColorsContext = createContext<MobilePalette>(mobileColors);

export function MobileAppearanceScope({night, children}: {night: boolean; children: React.ReactNode}) {
  return <MobileColorsContext.Provider value={mobilePalette(night)}>{children}</MobileColorsContext.Provider>;
}

export function useMobileColors(): MobilePalette {
  return useContext(MobileColorsContext);
}
