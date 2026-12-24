// Preloaded into the app server (NODE_OPTIONS=--require) so server-rendered pages see a chosen
// "now" (FAKE_NOW, epoch ms) that keeps ticking. Used to test TapCap before and after 8 PM.
const start = Number(process.env.FAKE_NOW);
if (start) {
  const RealDate = Date, base = RealDate.now(), shift = start - base;
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(RealDate.now() + shift); else super(...a); }
    static now() { return RealDate.now() + shift; }
  }
  FakeDate.parse = RealDate.parse; FakeDate.UTC = RealDate.UTC;
  globalThis.Date = FakeDate;
}
