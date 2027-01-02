import { hardcoreFrame, hardcoreLabel, missableLabel } from "../markers";

// Sizes and colours measured on the pages of Steam games. See docs/NOTES.md.
export const styles = `
.emu-ra { display: flex; flex-direction: column; gap: 16px; }
.emu-ra-before { margin-bottom: 16px; }
.emu-ra-heading { font-size: 18px; line-height: 22px; font-weight: 500; color: #fff; margin-bottom: 10px; }
.emu-ra-card { background: rgba(103, 112, 123, 0.2); }
.emu-ra-cards { display: flex; flex-direction: column; gap: 8px; }
/* Steam selects something while a new tab still slides in from the right. If that does not fit on the screen yet, the
   whole page scrolls to the side and stays there. This makes half of the width count. */
.emu-ra-card, .emu-ra-info, .emu-ra-board, .emu-ra-screenshots { scroll-margin-right: -50vw; }
.emu-ra-body { padding: 14px 10px 10px; }
.emu-ra-text { font-size: 16px; color: #8b929a; overflow-wrap: anywhere; }
.emu-ra-text svg { width: 20px; height: 20px; margin-right: 10px; vertical-align: -4px; }
.emu-ra-loading { display: flex; justify-content: center; padding: 40px 0; color: #8b929a;
  animation: emu-ra-appear 0.2s 0.3s both; }
.emu-ra-loading svg { width: 40px; height: 40px; }
@keyframes emu-ra-appear { from { opacity: 0; } }
.emu-ra-note { font-size: 13px; color: #8b929a; }
.emu-ra-label { font-size: 12px; font-weight: 700; letter-spacing: 0.5px; text-transform: uppercase; color: #b8bcbf; }
.emu-ra-avatar { width: 31px; height: 31px; flex-shrink: 0; }

.emu-ra-summary { background: #23262e; padding: 10px; display: flex; align-items: center; gap: 20px; }
.emu-ra-summary-text { font-size: 16px; color: #ccc; white-space: nowrap; }
.emu-ra-summary-text small { font-size: 16px; color: #888; }
.emu-ra-bar { flex: 1; height: 10px; border-radius: 8px; background: #060a0e; overflow: hidden; }
.emu-ra-bar > div { height: 100%; background: #1a9fff; }

/* The highlight is 4 pixels larger than what it is around. */
.emu-ra-row { position: relative; display: flex; overflow-x: scroll; scrollbar-width: none; margin: 0 -4px 4px;
  padding: 4px; scroll-padding: 0 4px; }
.emu-ra-row::-webkit-scrollbar { display: none; }
.emu-ra-badge { display: flex; flex-shrink: 0; margin-right: 8px; padding: 8px 0;
  transition: background-color 0.15s ease-in-out; }
.emu-ra-badge img { width: 74px; height: 74px; box-shadow: rgba(0, 0, 0, 0.333) 0 0 3px 0; }
.emu-ra-locked .emu-ra-badge img { width: 52px; height: 52px; }
.emu-ra-badge.emu-ra-open { width: 50%; box-sizing: border-box; padding: 8px; background: #3d4450; }
.emu-ra-badge-text { display: flex; flex-direction: column; min-width: 0; margin-left: 8px; }
.emu-ra-title { display: flex; gap: 8px; }
.emu-ra-badge-title { font-size: 16px; font-weight: 500; color: #fff; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.emu-ra-badge-description { font-size: 13px; line-height: 16px; font-weight: 300; color: rgba(255, 255, 255, 0.5);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.emu-ra-locked .emu-ra-badge-description { -webkit-line-clamp: 1; }
.emu-ra-badge-rate { font-size: 12px; color: #b8bcbf; margin-top: auto; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.emu-ra .emu-ra-hardcore { ${hardcoreFrame} }
.emu-ra-label-hardcore { ${hardcoreLabel} }
.emu-ra-label-missable { ${missableLabel} }
.emu-ra-goals { display: flex; gap: 20px; padding: 10px 10px 0; font-size: 13px; line-height: 16px; color: #8b929a; }
.emu-ra-goals b { font-weight: 500; color: #dcdedf; }

.emu-ra-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 12px; }
.emu-ra-column-label { font-size: 12px; line-height: 22px; font-weight: 500; text-transform: uppercase; color: #8b929a; }
.emu-ra-heading + .emu-ra-column-label { margin-top: 20px; }
.emu-ra-pictures { display: flex; padding: 10px; margin-bottom: 8px; }
.emu-ra-picture { width: 36px; height: 36px; box-sizing: border-box; padding: 3px; }
.emu-ra-picture .emu-ra-avatar { display: block; width: 30px; height: 30px; }
.emu-ra-row.emu-ra-players { margin: 0 0 8px; padding: 10px; scroll-padding: 0 10px; }
.emu-ra-player { display: flex; align-items: center; flex-shrink: 0; gap: 8px; min-width: 194px; margin-right: 10px;
  padding: 6px; }
.emu-ra-player.gpfocus { background: rgba(172, 178, 201, 0.14); }
.emu-ra-player-name { font-size: 16px; line-height: 18px; color: #b8bcbf; }
.emu-ra-player-time { font-size: 12px; line-height: 15px; color: #808080; white-space: nowrap; }
.emu-ra-more { font-size: 13px; line-height: 30px; text-align: center; color: #fff; background: #0e141b; }
.emu-ra-person { display: flex; align-items: center; gap: 8px; font-size: 14px; color: #8a8a8a; }
.emu-ra-name { color: #b3dfff; font-size: 15px; }
.emu-ra-list .emu-ra-person { padding: 6px 10px; }
.emu-ra-list .emu-ra-person > :last-child { margin-left: auto; }

.emu-ra-day { display: flex; align-items: center; font-size: 14px; text-transform: uppercase; letter-spacing: 1px;
  color: #8a8a8a; margin-bottom: 4px; }
.emu-ra-day::after { content: ""; flex: 1; height: 1px; margin-left: 8px; background: rgba(255, 255, 255, 0.1); }
.emu-ra-entry { margin-bottom: 16px; }
.emu-ra-entry-head { display: flex; align-items: center; gap: 8px; height: 36px; padding: 4px 6px; font-size: 14px;
  color: #8a8a8a; background: rgba(172, 178, 201, 0.14); }
.emu-ra-row.emu-ra-unlocks { margin: 0; padding: 12px; scroll-padding: 0 12px; background: rgba(172, 178, 201, 0.14);
  box-shadow: inset 0 7px 10px rgba(0, 0, 0, 0.15); }
.emu-ra-unlock { display: flex; align-items: center; flex-shrink: 0; max-width: 33%; margin: 6px;
  padding: 6px 10px 6px 6px; }
.emu-ra-unlock.gpfocus { background: rgba(172, 178, 201, 0.14); }
.emu-ra-unlock > :first-child { flex-shrink: 0; width: 64px; height: 64px; margin-right: 9px; }
.emu-ra-unlock > :last-child { min-width: 0; }
.emu-ra-unlock-title { font-size: 14px; line-height: 16px; font-weight: 300; color: rgba(255, 255, 255, 0.88); }
.emu-ra-unlock-title .emu-ra-label-hardcore { display: inline-block; vertical-align: top; }
.emu-ra-unlock-description { font-size: 13px; line-height: 16px; font-weight: 300; color: rgba(255, 255, 255, 0.5);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.emu-ra-unlock-more { position: relative; overflow: hidden; }
.emu-ra-unlock-more img { width: 100%; height: 100%; filter: blur(3px) brightness(0.6) saturate(2); }
.emu-ra-unlock-more span { position: absolute; inset: 0; font-size: 15px; line-height: 64px; letter-spacing: 1px;
  text-align: center; color: #fff; text-shadow: 1px 1px 1px #000; }

.emu-ra-row.emu-ra-recent { gap: 22px; margin: 0; padding: 10px 12px 15px; scroll-padding: 0 12px; border-radius: 3px;
  background: rgba(103, 112, 123, 0.2); }
.emu-ra-recent > div { display: flex; flex-direction: column; justify-content: center; flex-shrink: 0; }
.emu-ra-recent-next { position: relative; margin-left: 76px; }
.emu-ra-recent-next::before { content: ""; position: absolute; top: 24px; bottom: 6px; left: -50px; width: 2px;
  background: rgba(132, 154, 182, 0.6); }
.emu-ra-recent-other { position: relative; margin-left: 48px; }
.emu-ra-recent-other::before { content: ""; position: absolute; top: calc(50% - 3px); left: -38px; width: 6px;
  height: 6px; border-radius: 50%; background: rgba(132, 154, 182, 0.3); }
.emu-ra-recent-day { height: 24px; font-size: 14px; color: #cacbcd; }
.emu-ra-recent .emu-ra-unlock { box-sizing: border-box; max-width: 336px; }
.emu-ra-recent-shot img { display: block; height: 126px; box-shadow: 2px 2px 8px #000; }
.emu-ra-recent-rate { font-size: 13px; color: #717070; white-space: nowrap; }

.emu-ra-comments { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
.emu-ra-comment { display: flex; flex-direction: column; background: #23262e;
  box-shadow: rgba(0, 0, 0, 0.25) 0 2px 10px; }
.emu-ra-comment-text { flex: 1; min-height: 96px; padding: 12px; font-size: 14px; line-height: 18px; color: #dcdedf;
  overflow-wrap: anywhere; white-space: pre-line; }
.emu-ra-comment-text > div { display: -webkit-box; -webkit-line-clamp: 6; -webkit-box-orient: vertical;
  overflow: hidden; }
.emu-ra-comment.emu-ra-open .emu-ra-comment-text > div { display: block; }
.emu-ra-comment-foot { display: flex; align-items: center; gap: 8px; padding: 8px; font-size: 13px; color: #fff; }
.emu-ra-comment-foot small { display: block; font-size: 12px; color: #8b929a; }

.emu-ra-board { display: flex; align-items: center; gap: 16px; padding: 8px 10px; }
.emu-ra-board > :first-child { flex: 1; min-width: 0; }
.emu-ra-board-title { font-size: 16px; font-weight: 500; color: #fff; }
.emu-ra-board-score { text-align: right; font-size: 14px; color: #fff; white-space: nowrap; }
.emu-ra-board-score small { display: block; font-size: 12px; color: #8b929a; }

.emu-ra-info { display: grid; grid-template-columns: 145px 1fr auto; gap: 0 14px; }
.emu-ra-cover { width: 145px; max-height: 218px; object-fit: contain; object-position: top; border-radius: 2px;
  filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.32)); }
.emu-ra-info-title { font-size: 16px; line-height: 22.4px; color: #dcdedf; margin-bottom: 12px; }
.emu-ra-info-row { display: flex; gap: 5px; margin-bottom: 2px; font-size: 13px; line-height: 16px; color: #808486; }
.emu-ra-info-row span { color: #d3d3d3; overflow-wrap: anywhere; }
.emu-ra-facts { font-size: 13px; line-height: 24px; color: #919191; }
.emu-ra-buttons { display: flex; gap: 8px; }
.emu-ra-button.emu-ra-button { width: auto; min-width: 0; flex: none; padding: 10px 24px; border-radius: 2px;
  font-size: 16px; line-height: 20px; }
.emu-ra-screenshots { display: flex; flex-wrap: wrap; gap: 12px; }
.emu-ra-screenshots img { height: 240px; max-width: 100%; object-fit: contain; box-shadow: rgba(0, 0, 0, 0.25) 0 2px 10px; }
`;
