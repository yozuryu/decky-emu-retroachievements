export const styles = `
.emu-ra-panel { display: flex; flex-direction: column; gap: 10px; }
.emu-ra-panel-button.emu-ra-panel-button { width: 100%; min-width: 0; padding: 10px 12px; border-radius: 2px;
  font-size: 14px; line-height: 20px; }
.emu-ra-panel-note { font-size: 12px; line-height: 16px; color: #8b929a; }
.emu-ra-panel-problem { padding: 8px 10px; border-left: 3px solid #d9a336; background: rgba(217, 163, 54, 0.12);
  font-size: 12px; line-height: 16px; color: #dcdedf; }

.emu-ra-account { display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 3px;
  background: rgba(103, 112, 123, 0.2); }
.emu-ra-account img { width: 44px; height: 44px; border-radius: 3px; }
.emu-ra-account > div { min-width: 0; }
.emu-ra-account-name { font-size: 16px; line-height: 20px; font-weight: 700; color: #fff; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.emu-ra-account svg { flex-shrink: 0; width: 32px; height: 32px; margin: 6px; color: #e5b143; }

button.emu-ra-eye.emu-ra-eye { align-self: stretch; display: flex; width: auto; min-width: 0; padding: 10px;
  border-start-start-radius: 0; border-end-start-radius: 0; }
.emu-ra-eye svg { height: 20px; margin: auto; }

.emu-ra-update { display: flex; justify-content: space-between; padding: 8px 10px; border-left: 3px solid #1a9fff;
  background: rgba(26, 159, 255, 0.12); font-size: 14px; line-height: 20px; color: #fff; }

.emu-ra-scan-bar { display: flex; gap: 2px; height: 6px; border-radius: 3px; background: #060a0e; overflow: hidden; }
.emu-ra-scan-bar > div { flex: 0 1 0; min-width: 4px; transition: flex-grow 0.2s; }
.emu-ra-scan-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-size: 14px;
  color: #dcdedf; }
.emu-ra-scan-head b { font-size: 22px; line-height: 26px; color: #fff; }
.emu-ra-spinner { align-self: center; width: 20px; height: 20px; color: #1a9fff; }
.emu-ra-scan-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.emu-ra-groups { display: flex; flex-direction: column; gap: 2px; }
.emu-ra-group { display: flex; align-items: center; gap: 10px; padding: 8px 10px; background: rgba(103, 112, 123, 0.2);
  font-size: 13px; line-height: 18px; color: #dcdedf; }
.emu-ra-group > :nth-child(2) { flex: 1; }
.emu-ra-group > * { transition: opacity 0.2s; }
.emu-ra-none > * { opacity: 0.4; }
.emu-ra-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.emu-ra-arrow { width: 6px; height: 6px; border: solid #8b929a; border-width: 0 2px 2px 0; transform: rotate(-45deg); }
.emu-ra-group.gpfocus, .emu-ra-scanned.gpfocus { background: #3d4450; }
.emu-ra-scanned { padding: 10px 14px; background: rgba(103, 112, 123, 0.2); font-size: 15px; line-height: 20px;
  color: #dcdedf; }
.emu-ra-no-games { padding: 80px 24px; font-size: 16px; text-align: center; color: #8b929a; }
.emu-ra-scanned > div { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.emu-ra-choice { display: flex; align-items: center; gap: 10px; }
.emu-ra-choice b { flex: 1; text-align: end; }
.emu-ra-example { position: relative; align-self: center; width: 172px; height: 258px; zoom: 0.6; border-radius: 2px;
  background: linear-gradient(160deg, #4a5a70, #1b2431); box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5); }

.emu-ra-saved { display: flex; justify-content: space-between; font-size: 13px; line-height: 18px; color: #8b929a; }
.emu-ra-saved span:last-child { color: #dcdedf; }
`;
