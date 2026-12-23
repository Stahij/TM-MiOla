"use client";
import { createContext, useContext, useEffect, useState } from "react";
export type ThemeId = "cottagecore" | "glassmorphism" | "kawaii";
const ThemeContext = createContext<{theme:ThemeId;setTheme:(v:ThemeId)=>void}|null>(null);
export function ThemeProvider({children}:{children:React.ReactNode}) {
 const [theme,setThemeState]=useState<ThemeId>("cottagecore");
 useEffect(()=>{const v=localStorage.getItem("miola_visual_theme") as ThemeId|null;if(v&&["cottagecore","glassmorphism","kawaii"].includes(v))setThemeState(v);},[]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem("miola_visual_theme",theme);},[theme]);
 return <ThemeContext.Provider value={{theme,setTheme:setThemeState}}>{children}</ThemeContext.Provider>;
}
export function useTheme(){const value=useContext(ThemeContext);if(!value)throw new Error("useTheme must be inside ThemeProvider");return value;}
