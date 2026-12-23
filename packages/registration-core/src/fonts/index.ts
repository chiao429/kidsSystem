import localFont from 'next/font/local';

/** 圓體英數字；中文沒有對應字形，會落到系統字型 */
export const rounded = localFont({ src: './nunito-latin.woff2', weight: '600 900', variable: '--font-rounded', display: 'swap' });
