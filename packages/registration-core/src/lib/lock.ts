/** 會動到名額或序號的寫入（報名、修改課程、匯入）都用同一個 key，同一場活動一次只處理一筆 */
export const registrationLock = (eventId: string) => `registration:${eventId}`;
