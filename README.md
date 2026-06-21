# ₿ BTC Trade Bot (Next.js)

Next.js дээр бичсэн криптовалютын арилжааны bot. **4 нөхцлийн (4 Checklist) confluence**
стратегиар арилжаа хийж, өдөрт **дээд тал нь 5 удаа**, **RR 1:2–3** харьцаатай ажиллана.
Эхлээд **TEST (paper)** горимоор бодит Binance үнээр туршиж, амжилттай бол **Binance API**
холбож жинхэнэ арилжаанд шилжинэ. Дашбоардыг **гар утас, компьютер** хаанаас ч хармаар
харж, идэвхтэй болон хийгдсэн арилжааны түүхийг хадгална.

> ⚠️ **Анхааруулга:** Арилжаа эрсдэлтэй. Энэ бол санхүүгийн зөвлөгөө **биш**. Ямар ч bot
> $800 → $1500 болгоно гэж **баталгаажуулдаггүй** — алдагдал гарах бүрэн боломжтой.
> Эхлээд заавал TEST горимоор удаан хугацаанд туршиж, зөвхөн **алдаж болох мөнгөөр**
> жинхэнэ арилжаа хий.

---

## Юу хийдэг вэ

- 📊 **4 Checklist стратеги:** Тренд (EMA50/200) + Support/Resistance + RSI + Volume.
  4 нөхцөл **бүгд** таарвал л арилжаанд орно.
- 🎯 **Risk удирдлага:** trade тутамд equity-ийн тогтсон % (default 1.5%) эрсдэлд оруулна,
  RR 1:2–3, өдөрт дээд тал нь 5 trade, зэрэг 1 позиц.
- 🧪 **TEST / LIVE 2 горим:** TEST нь бодит үнээр симуляц хийнэ (мөнгө алдахгүй).
  LIVE нь Binance дээр жинхэнэ market order тавина (давхар хамгаалалттай).
- 📱 **Responsive дашбоард:** equity муруй, ашиг/алдагдал, зорилгын явц, win rate,
  идэвхтэй/хийгдсэн арилжаа, лог — гар утас, компьютероос харна.
- 💾 **Хадгалалт:** default JSON файл; Vercel дээр найдвартай 24/7-д үнэгүй Upstash Redis
  (1 env-ээр залгана).
- ⏰ **24/7 cron:** гадны үнэгүй cron (cron-job.org) эсвэл GitHub Actions-аар минут тутам.
- 🔬 **Backtest:** стратегиа түүхэн дата дээр шалгаж win rate / profit factor / max drawdown-ийг харах (`npm run backtest`). Live-тэй яг ижил accounting/exit логик ашигладаг.
- 🛡️ **Ухаалаг гарц + хамгаалалт:** Breakeven (ашигт орвол SL-ийг орцод авчрах) + ATR trailing stop; өдрийн max-loss зогсоолт + нийт drawdown kill-switch.
- 📈 **Аналитик:** profit factor, expectancy (R), max drawdown, дундаж ашиг/алдагдал самбар.

---

## Архитектур (товчхон)

```
app/
  page.tsx                 Дашбоард (UI)
  api/cron/tick/route.ts   Bot-ийн нэг "tick" (cron эндээс дууддаг)
  api/state/route.ts       Дашбоардын дата (read-only)
  api/bot/route.ts         Start / Pause / Reset
lib/
  config.ts                Бүх тохиргоо (env-ээс)
  binance.ts               Binance public дата + LIVE signed захиалга
  indicators.ts            EMA, RSI, ATR, S/R (цэвэр TS)
  strategy.ts              4-Checklist confluence логик
  risk.ts                  Позицийн хэмжээ, өдрийн хязгаар
  engine.ts                tick = дата→позиц удирдах→дохио→арилжаа→equity
  brokers/                 paper (TEST) ба live (Binance) broker
  storage/                 file / Upstash Redis / memory
```

Vercel бол serverless тул bot нь үргэлж ажилладаг process биш — **cron минут тутам
`/api/cron/tick`-ийг дуудаж** нэг шийдвэрийн мөчлөг гүйцэтгэдэг.

---

## 1) Локал дээр турших

```bash
npm install
cp .env.example .env      # шаардлагатай бол утгуудыг өөрчил
npm run dev               # http://localhost:3000

# өөр terminal-д нэг tick гараар ажлуулах:
npm run tick

# цөм логикийн офлайн тест (network шаардахгүй):
npm run selftest

# стратегиа түүхэн дата дээр backtest хийх (Binance дата татна):
npm run backtest            # default 1500 лаа
npm run backtest -- 3000    # 3000 лаа
```

> **Эхлээд backtest хий:** live явуулахаасаа өмнө `npm run backtest`-ээр profit factor
> (>1.3 бол сайн), win rate, max drawdown-г хараарай. Параметрүүдээ `.env`-ээр тааруулж
> дахин ажиллуулаад хамгийн тогтвортой үр дүнг ол. Backtest сайн ≠ ирээдүйн баталгаа,
> гэхдээ муу стратегийг урьдчилж шүүж өгнө.

> Локал дээр дата `./data/botstate.json`-д хадгалагдана. Cron-г симуляц хийхдээ
> `npm run tick`-ийг давтаж дуудна (эсвэл доорх cron-оо локал URL руу заа).

---

## 2) Vercel дээр deploy хийх

1. Энэ repo-г GitHub дээр push хий (доороос харна уу).
2. [vercel.com](https://vercel.com) → **New Project** → энэ repo-г import хий.
3. **Environment Variables** хэсэгт дор хаяж дараахыг нэм:
   - `CRON_SECRET` — урт санамсаргүй нууц үг (cron/удирдлагыг хамгаална).
   - (Хүсвэл) бусад тохиргоо — доорх хүснэгтийг үз.
4. **Deploy** дар. Дуусахад `https://your-app.vercel.app` URL гарна.

> Default-аар **TEST горим**, **file хадгалалт**-аар ажиллана. Доорх 2 алхмыг (cron +
> Upstash) хийснээр 24/7 найдвартай болно.

---

## 3) 24/7 cron тохируулах (үнэгүй)

### Сонголт A — cron-job.org (санал болгосон, 1 минут тутам)

1. [cron-job.org](https://cron-job.org) дээр бүртгүүл.
2. **Create cronjob**:
   - URL: `https://your-app.vercel.app/api/cron/tick?key=ТАНЫ_CRON_SECRET`
   - Schedule: **Every 1 minute**
   - Request method: `GET` (эсвэл POST)
3. Хадгал. Одоо bot минут тутам зах зээлийг шалгана.

### Сонголт B — GitHub Actions (5 минут тутам)

`.github/workflows/tick.yml` бэлэн байгаа. Repo → **Settings → Secrets and variables →
Actions**:
- Variable `BOT_URL` = `https://your-app.vercel.app`
- Secret `CRON_SECRET` = таны нууц

### Сонголт C — Vercel Cron (Pro $20/сар)

`vercel.json`-д нэмбэл минут тутам ажиллана (Pro plan хэрэгтэй; free дээр өдөрт 1 удаа):

```json
{ "crons": [{ "path": "/api/cron/tick", "schedule": "* * * * *" }] }
```

Vercel cron нь `Authorization: Bearer $CRON_SECRET` header-ийг автоматаар явуулна.

---

## 4) Найдвартай хадгалалт — Upstash Redis (үнэгүй, Vercel-д зайлшгүй)

Vercel-ийн file хадгалалт нь tick хооронд **устдаг** (serverless). 24/7 найдвартай
ажиллахын тулд:

1. [upstash.com](https://upstash.com) → үнэгүй **Redis Database** үүсгэ.
2. **REST API** хэсгээс `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`-г хуул.
3. Vercel-ийн Environment Variables-д 2-уланг нь нэмээд **Redeploy** хий.

Bot автоматаар Redis рүү шилжинэ (дашбоард дээрх анхааруулга алга болно).

---

## 5) Туршилтын үе (3–7 хоног)

- `BOT_MODE=TEST` (default) хэвээр үлдээ.
- Cron ажиллаж эхэлмэгц дашбоард дээр equity муруй, арилжаа, win rate бүртгэгдэнэ.
- 3–7 хоног ажлуулж: **win rate**, **нийт PnL**, **drawdown**, өдрийн trade тоог ажигла.
- Тохиргоог (`RISK_PER_TRADE_PCT`, `RR_TARGET`, `TIMEFRAME`, RSI/Volume г.м.) тааруул.

---

## 6) Жинхэнэ арилжаанд шилжих (Binance LIVE)

> ⚠️ Энэ мөчөөс жинхэнэ мөнгө эрсдэлд орно. Эхлээд бага дүнгээр эхэл.

1. Binance → **API Management** → API key үүсгэ:
   - **Enable Spot Trading** заавал асаа.
   - **Withdrawals-г АСААХГҮЙ** (bot мөнгө гаргах ёсгүй).
   - Боломжтой бол **IP whitelist**-д Vercel-ийн гарах IP-г нэм.
2. Vercel env-д нэм:
   - `BINANCE_API_KEY`, `BINANCE_API_SECRET`
   - `BOT_MODE=LIVE`
   - `LIVE_CONFIRMED=true`  ← давхар хамгаалалт; энэ үнэн биш бол LIVE асаасан ч paper хэвээр.
3. Redeploy. Дашбоард дээр горим **LIVE** (улаан) болно.

**Анхаар:** одоогийн LIVE broker нь зөвхөн **spot, LONG** market order тавьдаг
(spot дээр short хийх боломжгүй). SL/TP-г bot өөрөө хянаж, хүрэхэд market order-оор
хаадаг — тиймээс cron тогтмол ажиллаж байх ёстой. Бодит мөнгөөр эхлэхээсээ өмнө
жижиг дүнгээр заавал шалга.

---

## Тохиргоо (Environment variables)

| Хувьсагч | Default | Тайлбар |
|---|---|---|
| `SYMBOL` | `BTCUSDT` | Арилжааны хос |
| `TIMEFRAME` | `15m` | Лааны хугацаа |
| `START_BALANCE` | `800` | Эхний үлдэгдэл (USDT) |
| `GOAL_BALANCE` | `1500` | Зорилтот үлдэгдэл |
| `RISK_PER_TRADE_PCT` | `1.5` | Trade тутмын эрсдэл (%) |
| `MAX_TRADES_PER_DAY` | `5` | Өдрийн дээд хязгаар |
| `MAX_CONCURRENT` | `1` | Зэрэг нээх позиц |
| `RR_TARGET` / `RR_MIN` / `RR_MAX` | `2.5 / 2 / 3` | Reward:Risk харьцаа |
| `RSI_LONG_MIN/MAX` | `45 / 68` | LONG-ийн RSI муж |
| `VOL_MULT` | `1.2` | Volume батлах коэффициент |
| `SR_PROXIMITY_PCT` | `0.6` | Үнэ S/R-ээс хэдэн % дотор байх |
| `ALLOW_SHORT` | `false` | Spot дээр short боломжгүй |
| `BOT_MODE` | `TEST` | `TEST` эсвэл `LIVE` |
| `LIVE_CONFIRMED` | `false` | LIVE-д заавал `true` байх |
| `CRON_SECRET` | — | Cron/удирдлагын нууц |
| `BINANCE_API_KEY/SECRET` | — | LIVE-д шаардлагатай |
| `UPSTASH_REDIS_REST_URL/TOKEN` | — | Найдвартай хадгалалт |

Бүрэн жагсаалтыг `.env.example`-ээс үз.

---

## Стратеги — 4 Checklist (LONG)

1. **Тренд:** EMA50 > EMA200 **ба** үнэ EMA50-аас дээш (өсөлтийн чиглэл).
2. **Support/Resistance:** үнэ ойрхон support түвшинд (≤0.6%) — өсөлтийн доторх залруулга.
3. **RSI:** RSI 45–68 хооронд **ба** өсч буй (хэт авагдаагүй, импульс эерэг).
4. **Volume:** одоогийн volume дунджаас ≥1.2 дахин их (хөдөлгөөнийг батлана).

4-үүлэн таарвал: орцыг одоогийн үнээр, **SL** = ATR×1.5 (support доор), **TP** = SL
зайны RR дахин (default 2.5R). Бүх параметрийг env-ээр тохируулна.

---

## GitHub руу push хийх

```bash
git add -A
git commit -m "BTC trade bot"
git push -u origin claude/happy-goodall-qaphx4
```

---

## Асуулт, алдаа засвар

- **Дашбоард хоосон / үнэ 0:** cron хараахан ажиллаагүй. `npm run tick` эсвэл дашбоард
  дээрх **⚡ Tick** товчоор гар аргаар нэг удаа ажлуул.
- **Лог дээр `Host not in allowlist`:** хөгжүүлэлтийн орчны network хязгаарлалт. Vercel
  дээр энэ гарахгүй.
- **Vercel дээр trade устаж байна:** Upstash Redis-ийг залга (4-р алхам).
- **Binance 451/403:** зарим бүс нутагт `api.binance.com` хаалттай. Дата нь
  `data-api.binance.vision`-аар орох тул TEST ажиллана; LIVE-д бүсээ шалга.
```
