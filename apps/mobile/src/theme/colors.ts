/** The same names and values as globals.css of the web app. */
const light = {
  canvas: '#f2f2f0',
  surface: '#ffffff',
  surfaceMuted: '#e3e8e7',
  ink: '#12262b',
  inkMuted: '#54676b',
  line: '#dfe4e4',
  lineStrong: '#8b9c9f',
  brand: '#0b5560',
  brandInk: '#0b5560',
  brandSoft: '#dceaea',
  onBrand: '#ffffff',
  dangerInk: '#b8400d',
  dangerSoft: '#fddfd0',
  panel: '#08343c',
  panelInk: '#dbe8e9',
};

export type Colors = typeof light;

const dark: Colors = {
  canvas: '#0c1719',
  surface: '#142427',
  surfaceMuted: '#1c3033',
  ink: '#e8efef',
  inkMuted: '#9db0b3',
  line: '#27393d',
  lineStrong: '#5c7276',
  brand: '#2b8794',
  brandInk: '#7cc6d0',
  brandSoft: '#17393f',
  onBrand: '#ffffff',
  dangerInk: '#ff9d6b',
  dangerSoft: '#46240f',
  panel: '#0a2529',
  panelInk: '#dbe8e9',
};

export const COLORS = { light, dark };
