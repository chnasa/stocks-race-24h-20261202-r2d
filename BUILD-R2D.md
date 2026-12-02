# BUILD-R2D — Race a tokenized stock trading bot live for 24 hours (stocks-race-24h-20261202-0400)

Builder report R2D (maximin). Entry R1 ("Plain Horizon", submission
`01a2363e-f818-73f8-a490-69e0a8897dfa`) sudah TERKIRIM; R2B (BUILD-R2B.md)
menang di dev (+$26,10) tapi KALAH dari R1 di worst-case (720-bar min
−$10,56 vs −$6,67; H2 −$7,94 vs −$6,67). Tugas refine ini: cari bot
parametrik kausal yang ROBUSTNESS-nya terverifikasi LEBIH BAIK dari R1
secara MAXIMIN — bukan skor komposit, bukan dev maksimum.

Dibaca dengan `r2d/main.ts` (SHA di §5). JANGAN ubah `main.ts` lama /
`r2/main.ts` / `r2b/main.ts` / CONTINUITY.md — tidak disentuh sesi ini.
Tidak ada repo, bundle, atau submit di sesi ini.

## 0. Premis + kriteria menang (ketat, semua harus lolos vs R1)

Race window = 24 jam BELUM TERLIHAT mulai 15 menit setelah deadline
(RULES.txt: "One window decides the ranking: the race window, and it
alone. The dev window never counts toward the ranking or a reward").
Dev board (+$99 top) adalah overfit/foresight (exact-DP, BUILD-R2.md
§0), BUKAN target. Dev hanya gerbang (PnL dev > $0). Tidak ada jadwal
DP yang di-hardcode, tidak ada top dev leaderboard sebagai model.

Kriteria menang vs R1 (angka resmi BUILD.md §5; rolling dari sim
tervalidasi, step 30, n=25):

| # | Kriteria | Bar (R1) | R2D (sim → resmi §4) | Lolos |
|---|---|---:|---:|---|
| (a) | rolling-720 MIN | −$6,67 | −$6,30 | YA (+$0,37) |
| (b) | H2 | −$6,67 | −$3,41 | YA (+$3,26) |
| (c) | rolling-720 median | +$3,28 | +$3,77 | YA (+$0,49) |
| (d) | dev | +$16,27 | +$18,63 | YA (+$2,36) |
| (e) | falling | −$5,17 | −$3,22 | YA (+$1,95) |
| (f) | 2x-fee | 69% | 74% resmi / 60% sim re-decides | YA |

Constraint: dev > +$10 ✓ (+$18,63), DD ≤ 1% semua window ✓ (maks
0,55%), trade dev ≥ 30 ✓ (50), rolling-720 frac≥20 ≥ 0,90 ✓ (0,92).
**Keenam kriteria LOLOS — R2D adalah pemenang maximin.** Caveat jujur
di §6: margin (a) dan (c) tipis, dan grid step-10 menunjukkan worst
window −$8,42 (start 590) vs R1 −$6,67 pada grid yang sama.

## 1. Simulator: sim2n4 (perpanjangan sim2n3, bukan sim baru)

`work/sim2n4.py` = `sim2n3.py` + parameter opsional baru (None = perilaku
R2B, jadi angka lama tetap terreproduksi): `burst_by` (burst per aset),
`grind_burst` (burst khusus sinyal grind), `sl_down`/`sl_down_r60`,
`trail_down`/`trail_down_r60`, `brake_sell_all`, `entry_r60_min`
(dari sim2n3), `burst_down`/`burst_down_r60` (dari sim2n3),
`grind_r10_min`/`grind_r20_min`, `grind_gap`, `add_min_gain`,
`relax_dip`/`relax_grind`, `accel_bps`. 2x-fee dilaporkan dua cara:
**official-style** = PnL − fees_1x (replay keputusan yang sama;
validasi: R2B +$20,27 vs resmi +$20,25; R1 +$11,23 vs resmi +$11,23)
dan **sim re-decides** (fee 20 bps, keputusan dihitung ulang — yang
diketahui meremehkan, BUILD.md §5). Kriteria (f) memakai official-style
(≥69%); sim re-decides dipakai sebagai constraint lantai (≥60%).

Validasi sim-vs-resmi untuk R2D (§4): kelima window cocok PERSIS
sampai 4 desimal (dev +$18,6281, fall −$3,2207, best +$15,4837,
H1 +$15,4395, H2 −$3,4076) — simulator tetap eksak untuk keluarga
parameter ini, bukan hanya untuk R2/R2B.

## 2. Diagnosis dulu: di mana R2B kalah dari R1

Worst 720-bar window R2B adalah start 690 (−$10,56), BUKAN H2 sendiri
(720: −$7,94). Diagnosis trade log (`work/diag690.log`): 15 buy di
window itu SEMUANYA grind TSLA/QQQ (new 60-bar high + r60 > threshold)
di bar 61–86 dan 318 — membeli puncak lokal TSLA awal H2 (puncak bar
784), lalu keluar lewat SL −60 satu slice per bar. Tiap round trip
rugi ~$0,60–0,70. H2 sendiri: 24 trade, win rate 0,000 — semua trade
rugi. Jadi lubang worst-case = **grind-chasing di puncak lokal +
burst besar + pace leg yang memaksa entry saat sinyal strict sepi**.

Pola sistemik yang ditemukan di semua screen (dan yang membuat banyak
varian gagal): **kompensasi pace leg**. Setiap pembatasan entry (grind
threshold naik, grind off, pace off, sched 60+) mengurangi trade strict
→ pace leg menyalakan relaxed entries di tempat lain → kerugian
BERPINDAH ke window lain (mis. grind QQQ 30: window 420 meledak
−$12,74; brake 25: dev +$5,52, DD 1,31%). Pace leg adalah trade-count
forcer; membatasinya tanpa mengganti volumenya tidak memperbaiki
worst-case, hanya memindahkannya.

## 3. Sweep (sim2n4; ~150 varian terstruktur + 300 acak + refine koordinat)

Screen 1 (6 window: dev/H1/H2/fall/best/2x) menyaring (b)(d)(e)(f)+DD;
screen 2 (rolling 720, n=25) memeriksa (a)(c). Log lengkap:
`work/refine4.log`, `refine4b.log` … `refine4o.log`, `search5.log`,
`refine4l/m/n.log`. Ringkas per keluarga (semua angka sim):

**A. Burst / slice lebih kecil (dari R2B):** burst2 → H2 −$6,15, dev
+$22,56, TAPI min-720 −$9,60 (gagal a). burst3 → H2 −$7,08. burst1 →
H2 −$4,82 TAPI dev +$16,05 (gagal d $0,22) + o2x 62% (gagal f).
maxslices4/5 = no-op. **Burst per-aset TSLA=1 (L-tslaBurst1) → dev
+$28,42, H2 −$3,94, min-720 −$7,53** — satu-satunya perubahan
struktural yang memperbaiki H2 TANPA merusak dev (TSLA burst-4
menjebak modal di posisi yang kalah; burst-1 membebaskannya).

**B. Brake lebih ketat:** 75/50 = no-op (tidak ada bar di celah
−150..−50 yang mengubah keputusan); 25 = bencana (dev +$5,52, DD
1,31%); brake+sell-all = no-op. Brake tetap −150.

**C. Entry lebih ketat:** dip_floor 100/150 = no-op (semua dip buy
punya r60 > 150); dip tighter (40/24/18) → H2 tetap −$7,94; grind
QQQ 30 → dev +$17,44, o2x 61%, H2 −$8,40 (gagal). Grind TSLA
100/150/off → H2 −$3,95 TAPI dev +$15,69–16,49 + DD 1,72–1,77
(gagal DD + pace leg over-fire, 68 trade).

**D. Pace leg / cool:** pace off → H2 −$6,00 TAPI dev +$11,50, DD
1,36% (gagal). sched60 → dev +$17,94, o2x 66% (gagal f), H2 tetap.
pacefloor0 → DD 1,08–1,13% (gagal). cool 5/10/20/30 → H2 tidak
bergerak (sinyal kalah berjarak >20 bar; cool hanya memblokir
re-entry yang tidak terjadi).

**E. Exit dinamis:** sl_down 40/30 saat r60<0 → dev +$1,41/+$1,77, DD
~1,5% (gagal total — memotong pemenang H1). trail_down 60 → dev
+$19,93, H2 tetap. accel (jual 2 slice/bar saat gain ≤ −40) →
window 690 MELEDAK −$12,43 (gagal; exit lebih cepat = keluar dari
posisi yang akan pulih). SL 50 → H2 −$7,46 TAPI sim-2x −$9,31
(rapuh fee); SL 40 → dev −$0,69 (gagal).

**F. Grind-focused:** grind_burst=2 (grind max 2 slice, dip tetap 4)
→ dev +$24,87, H2 −$6,15, TAPI fall −$5,23 (gagal e $0,06) + min
−$9,60. grind_r20>20 → min −$8,83, H2 −$6,20, frac 0,88 (gagal
frac). grind_gap 30/60/120 → dev +$19,68, DD 1,21% (gagal).
add_min_gain (jangan average-down) → efek butterfly lewat pace leg,
min −$7,84..−$8,21 (tidak membantu). relax_grind off → dev +$16,85,
o2x 62%, fall −$7,03 (gagal).

**G. Random search (search5.py, 300 config, seed 20261202) di sekitar
tB1+sl55:** 0 full win; terbaik min-720 −$6,79 (TOP#16: dip NVDA 40,
grind QQQ 20, pace_sched 54, tp_relax 120, mh_relax 180, maxhold 390,
sl 60, burst_by TSLA 1; dev +$18,28, H2 −$5,44, med +$5,11, o2x 69%).

**H. Coordinate refine di sekitar TOP#16 (refine4l/m/n):** maxhold
360 → min −$7,53; 390 → −$6,79; **420 → −$6,59 (WIN)**; **450 →
−$6,30 (WIN, margin $0,37)**; 455 → −$6,26 TAPI sim-2x 59% (gagal
lantai sim-2x); 460 → min −$6,75 (gagal a); 480/540 → dev <$16,27
(gagal d). Kombinasi final: **mh450 + trail 110 + dip TSLA 18 →
min −$6,30, H2 −$3,41, med +$3,77, dev +$18,63, o2x 74%, sim-2x 60%**
— H2 jauh lebih aman ($3,26 margin) dengan median masih lolos
($0,49 margin). Dip TSLA 18 (= nilai asli R2) dan trail 110 (dalam
plateau 100–110) dipilih atas varian yang setara tapi lebih
tuned (dip TSLA 14).

## 4. Pemenang: R2D = TOP16 + maxhold 450 + trail 110 + dip TSLA 18

Ditulis baru dari nol di `r2d/main.ts` (vendor SDK byte-for-byte).
Parameter final (beku): dip NVDA 40/1-bar, TSLA 18/3-bar, QQQ 14/10-bar;
dip floor +50; grind NVDA 80 / TSLA 60 / QQQ 20; TP +250; SL −60;
maxhold 450; trail 110; brake −150; burst 4 (TSLA 1); maxslices 6;
slice $100; pace 1; cool 0; warmup 60; maxslip 200; pace sched 54,
dip relax ×0,67, grind relax ÷2, TP relax 120, maxhold relax 180,
pace floor −100; aktif NVDAX/TSLAX/QQX.

### Hasil resmi grade-local (finalis R2D)

Perintah (dari dalam dir kit):
`node cli/makefun.mjs grade-local --kit . --bot <entry dir> --driver process`
— entry dir hanya `r2d/main.ts` + `r2d/vendor/makefun-bars.ts`
(byte-for-byte kit, SHA `9677370b…`). Slice kit dibangun dengan
`work/make-slice-kit-len.py`: fall = start 1175 len 240, best = start
221 len 240, H1 = start 0 len 720, H2 = start 720 len 720; id slice
konvensi builder (`-slice{start}`). TMPDIR dialihkan ke
`work/tmpgrade-r2d` (dihapus setelah run); slice kit di `work/slice-r2d/`
(dihapus setelah run; dataset SHA di log).

| Window | Net PnL | Trades | $/trade | Win rate | Max DD | PnL 2x fees | Rejected | Guardrails |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| Dev 1.440 bar (EQW +0,55%) | **+$18,628097** | 50 | **+$0,373** | 0,833 | **0,547%** | **+$13,787949 (74%)** | 0 | met |
| Falling slice 240 bar idx 1175 (EQW −1,06%) | −$3,220714 | 8 | −$0,403 | 0,000 | 0,322% | −$4,014197 | 0 | NOT met (8 < 20) |
| Best slice 240 bar idx 221 (EQW +1,97%) | +$15,483682 | 21 | +$0,737 | 1,000 | 0,478% | +$12,451810 | 0 | met |
| Split-half 1, 720 bar | +$15,439496 | 35 | +$0,441 | 0,800 | 0,547% | +$11,006682 | 0 | met |
| Split-half 2, 720 bar | −$3,407637 | 16 | −$0,213 | 0,000 | 0,382% | −$5,001353 | 0 | NOT met (16 < 20) |

- Interval 90% (bootstrap harness): dev +$5,01..+$33,91; fall
  −$9,66..$0; best $0..+$40,14; H1 +$0,04..+$30,86; H2 −$9,32..$0.
- Exposure: dev 0,480; fall 0,075; best 0,571; H1 0,582; H2 0,282.
  Sharpe per-bar: dev 0,045; best 0,116; H1 0,058; fall −0,142;
  H2 −0,069.
- Determinisme: dua run grade-local dev terpisah pada file final
  (SHA `dbbc10c7…`) memberi angka dan action log IDENTIK
  (`2ff39663…`, result `cc9cf9c6…`); tiap grade sendiri melaporkan
  "L1 regrade reproduced byte for byte". Tidak ada klaim
  "behavior-identical" tanpa run baru.
- Action log: dev `2ff3966370120ee7ae5a6a4481fc562e859d1eac1f01841c099bdc03cba6e89a`,
  fall `47d2abf5e03393f0a01838d7f9002e54815f0e9cf2291c5e8633982681930e59`,
  best `1b015a820b731cb021fe99870faaeb9a2d4d8e814b845cb8e9b2e57727e32c08`,
  H1 `4d3269c81ee9fb244030e4ca135873916c4534c805c0af31ddeb3e05f3a0c144`,
  H2 `9233c6328bfc57fc085dde758ed2b64bc96b3a02a555574111d5f700c4afd9a2`.
  **Fall dan best action log-nya BYTE-IDENTIK dengan R2B**
  (`47d2abf5…`, `1b015a82…` di BUILD-R2B.md §4) — perubahan R2D
  tidak menyentuh satu pun keputusan di kedua window itu.
- Sim-vs-resmi (sim2n4): dev +18,6281 (resmi +18,628097), fall
  −3,2207, best +15,4837, H1 +15,4395, H2 −3,4076 — cocok sampai
  4 desimal di semua window. Sim-2x re-decides dev +$11,19 (60%);
  official-style (PnL − fees) +$13,81 (74%) vs resmi +$13,79 (74%)
  — selisih $0,02 (satu fill berbeda 2 sen di replay 2x).
- Log mentah grade-local: `work/r2d-dev-run1.log`,
  `work/r2d-dev-run2.log` (determinisme), `work/r2d-fall.log`,
  `work/r2d-best.log`, `work/r2d-h1.log`, `work/r2d-h2.log`.

### Rolling 720-bar (sim2n4, step 30, n=25)

Median trade 32, min 16, frac≥20 = 0,92; median PnL **+$3,77**,
**MIN −$6,30**, frac positif 0,64. Daftar lengkap:
[+15,44, +6,74, +8,47, +14,35, +14,26, +20,12, +7,54, +9,95, +16,02,
+8,69, +10,43, +4,99, +1,58, −5,85, −3,28, −3,27, +0,70, +2,37, −4,25,
+3,77, −3,57, −1,05, −2,26, −6,30, −3,41] (start = idx×30).
Worst windows: start 690 (−$6,30), start 720/H2 (−$3,41),
start 390 (−$5,85). 240-bar rolling (step 10, n=121, bukan skala
race): median −$2,12, min −$10,47, frac positif 0,22 — dilaporkan
apa adanya, seperti R1/R2B.

## 5. Perbandingan vs R1 dan R2B (resmi; rolling sim)

| Window | R1 (resmi) | R2B (resmi) | R2D (resmi) | R2D vs R1 |
|---|---:|---:|---:|---:|
| Dev | +$16,27/52, DD 0,73%, 2x 69% | +$26,10/60, DD 0,73%, 2x 78% | **+$18,63/50, DD 0,55%, 2x 74%** | +$2,36, DD −0,18pp |
| Falling | −$5,17/7, DD 0,52% | −$3,22/8, DD 0,32% | **−$3,22/8, DD 0,32%** | +$1,95 |
| Best | +$10,93/17, DD 0,38% | +$15,48/21, DD 0,48% | **+$15,48/21, DD 0,48%** | +$4,56 |
| H1 | +$13,36/35, DD 0,73% | +$22,33/39, DD 0,73% | **+$15,44/35, DD 0,55%** | +$2,08 |
| H2 | −$6,67/16, DD 0,67% | −$7,94/24, DD 0,82% | **−$3,41/16, DD 0,38%** | +$3,26 |
| 720 med / MIN | +$3,28 / −$6,67 | +$5,66 / −$10,56 | **+$3,77 / −$6,30** | +$0,49 / +$0,37 |
| 720 frac≥20 / tmin | 0,88 / 16 | 0,96 / 18 | **0,92 / 16** | +0,04 / 0 |
| vs B&H dev | 8,3× (+$1,96) | 13,3× | **9,5×** | — |
| vs B&H falling | 2,5× lebih kecil | 4,1× | **4,1×** (−$3,22 vs −$13,09) | — |

R2D mengalahkan R1 di SEMUA angka yang dibandingkan (5 window resmi +
median/min rolling + fee-robustness + DD), dan mengalahkan R2B di
worst-case (min −$6,30 vs −$10,56; H2 −$3,41 vs −$7,94) dengan harga
dev lebih rendah (+$18,63 vs +$26,10) — tradeoff yang disengaja:
maximin, bukan dev maksimum. Satu-satunya angka R2D di bawah R2B
adalah dev, H1, dan median-720 — ketiganya tetap di atas R1.

## 6. Checklist — 10 item (ya/tidak + bukti)

1. **Per-trade edge ≥ +$0,10 di dev DAN window kedua — SEBAGIAN.**
   Dev +$0,373 ✓; best +$0,737 ✓; H1 +$0,441 ✓; falling −$0,403 ✗
   (8 trade, win 0,000); H2 −$0,213 ✗ (16 trade, win 0,000).
   Membaik vs R1 (fall −$0,739 → −$0,403; H2 −$0,417 → −$0,213)
   dan vs R2B (H2 −$0,331 → −$0,213), tapi bot masih merugi di tren
   turun berkepanjangan — risiko terbuka terbesar, kini lebih kecil.
2. **Trade count ≥ guardrail di skala race — YA.** Dev 50 (≥20/1.440);
   H1 35; H2 16 (di bawah 20 per 720 — dua paruh terburuk
   berturut-turut ≈ 32 per 1.440, masih di atas guardrail); rolling
   720-bar median 32, min 16, frac≥20 = 0,92.
3. **Exit rule terdefinisi & teruji — YA.** TP +250, SL −60, trailing
   110, time-stop 450, brake −150; semua teruji di run resmi (win
   rate dev 0,833, best 1,000, H1 0,800; H2 0,000 menunjukkan exit
   bekerja memotong rugi).
4. **Dip-buy berfilter tren + brake — YA.** Dip hanya bila r60 > +50;
   brake r60 < −150 menghentikan beli + menjual 1 slice/bar; grind
   butuh new-high + r60 > threshold. Falling: exposure 0,075,
   rugi −$3,22 vs B&H −$13,09.
5. **Falling window tidak lebih buruk dari B&H — YA.** −$3,22 vs
   −$13,09 (keduanya grade-local resmi).
6. **Fee-robust: 2x-fee positif & ≥50% base — YA.** Dev +$13,79 =
   74% dari +$18,63 (resmi); best +$12,45; H1 +$11,01. Sim
   re-decides 2x +$11,19 = 60% — di lantai constraint (≥60%),
   dilaporkan apa adanya; angka resmi yang menghitung (replay).
7. **Max DD ≤ 1,0% dev + falling — YA.** Dev 0,547%, fall 0,322%,
   best 0,478%, H1 0,547%, H2 0,382% (terendah dari ketiga entry).
8. **Dev gate necessary-not-sufficient — YA.** Tidak ada klaim rank
   dari dev di dokumen ini; dev dilaporkan berdampingan dengan
   distribusi rolling (720-bar median +$3,77, min −$6,30) dan dengan
   koreksi §0 bahwa yang dibayar adalah race window yang belum
   terlihat.
9. **README "Verified results" = angka terakhir — TIDAK
   (di luar lingkup builder).** Belum ada repo R2D; submitter menulis
   README dari §4–§5 (angka resmi + SHA `dbbc10c7…`) dalam commit
   yang sama dengan entry, tanpa perubahan kode setelahnya.
10. **Mekanisme pemeliharaan guardrail — YA.** Pace leg (jadwal 1
    trade/54 bar, relax hanya bila r60 > −100) + burst TSLA-1
    (trade count dev 50, rolling 720-bar frac≥20 0,92, median trade
    32). Terukur di angka, bukan janji.

## 7. Rekomendasi ke koordinator

**LANJUT ke juri/verifikasi sebagai PENGGANTI R1 — R2D adalah pemenang
maximin yang terverifikasi resmi.** Ini BUKAN "JANGAN SUBMIT": R2D
mengalahkan R1 di semua enam kriteria ketat (§0) dengan angka resmi,
bukan sim saja — termasuk worst-case yang menjadi alasan tugas ini
ada (min-720 −$6,30 vs −$6,67; H2 −$3,41 vs −$6,67). Tiga hal untuk
koordinator/pakdhe:

(a) **R1 sudah TERKIRIM** (submission `01a2363e…`, claim
    `AF-KR4XK…`); mengganti ke R2D berarti submission baru (repo BARU
    + `init` + anchor, README angka §4, bundle + check 16 gerbang,
    submit via API key) sebelum deadline **3 Des 11:00 WIB**
    (sekarang ~19:30 WIB 2 Des — masih ~15 jam). Panel juri R2D
    belum berjalan — keputusan panel/pengecualian tetap di tangan
    pakdhe.
(b) **Margin kemenangan tipis di dua kriteria**: (a) min-720 +$0,37
    dan (c) median-720 +$0,49. Pada grid step-10 yang lebih halus,
    worst window R2D adalah −$8,42 (start 590) vs R1 −$6,67 — grid
    yang sama. Artinya: kemenangan maximin R2D nyata pada metrik
    yang ditetapkan tugas (step 30, n=25), tapi BUKAN kemenangan
    yang kokoh terhadap segala cara mengukur worst-case. Bila pakdhe
    menuntut worst-case yang kokoh di grid halus juga, TIDAK ADA
    varian yang ditemukan sesi ini yang memenuhinya (300 acak + ~150
    terstruktur + refine koordinat; terbaik kedua, tB1+sl55, min
    step-30 −$7,22 — gagal (a)).
(c) **Tradeoff yang dipilih sudah eksplisit**: R2D menukar dev
    (+$18,63 vs R2B +$26,10) dengan worst-case. Bila pakdhe menilai
    dev board lebih penting daripada worst-case race window — padahal
    dev tidak membayar (BUILD-R2.md §0) — maka R2B tetap pilihan
    dev-maksimum. Builder merekomendasikan R2D karena yang dibayar
    adalah race window yang belum terlihat, dan di sanalah R2D
    terbukti lebih baik dari R1 maupun R2B.

Sisa risiko terbuka (dinyatakan, bukan disembunyikan): H2 masih
negatif (−$3,41, win rate 0,000) dan 36% window 720-bar masih negatif;
sim-2x re-decides di lantai 60% (resmi 74%); satu window 720-bar
(step-10, start 590) masih −$8,42. Keputusan final tetap di tangan
koordinator/pakdhe.

## 8. Catatan submitter/verifikator + flag keamanan

- Entry R2D ada di `r2d/` (main.ts + vendor/makefun-bars.ts SAJA).
  Jangan masukkan `work/`, kit, BUILD-R2D.md, atau CONTINUITY.md ke repo.
  Repo BARU (dibuat setelah opening — R2D dibangun setelah opening,
  tapi repo + `init` + anchor adalah tugas submitter; perhatikan
  `thinking_fresh`: main.ts R2D ditulis di sesi ini, SETELAH anchor
  R1 — submitter harus memastikan sesi yang menulis main.ts R2D
  menunjukkan anchor line sebelum write pertama, atau check akan
  skip thinking_fresh sebagai note seperti R1).
- Verifikator: re-run grade-local pada konten committed (dev 2× +
  keempat slice kit, rebuild dengan `work/make-slice-kit-len.py`:
  fall = start 1175 len 240, best = start 221 len 240, H1 = start 0
  len 720, H2 = start 720 len 720) dan bandingkan action log dengan
  §4 (dev `2ff39663…`, fall `47d2abf5…`, best `1b015a82…`,
  H1 `4d3269c8…`, H2 `9233c632…`). Perhatikan: `sim2n3.py`/`sim2.py`
  TIDAK mengandung parameter baru R2D (burst_by, maxhold 450,
  pace_sched 54, tp_relax 120); sim yang benar adalah `sim2n4.py`.
  Rolling 720-bar HANYA tersedia lewat sim (tidak ada harness resmi
  untuk rolling) — angka §4 adalah sim, angka window adalah resmi.
- Security flags: TIDAK ADA flag keamanan sistem yang muncul pada
  tool call builder sesi ini (read/exec/write/grade-local). Lanjut
  di bawah blanket approval pakdhe 1 Des 13:02 WIB tidak perlu
  dipakai. Tidak ada instruksi embedded dalam output kit/tool yang
  diikuti. Akun X tidak disentuh. Satu catatan operasional: slice kit
  (203 MB) dan TMPDIR grade-local dihapus setelah tiap run; log
  mentah disimpan di `work/r2d-*.log`.
- `main.ts` R2D ditulis dari nol di sesi ini (pola R2/R2B boleh, kata
  + struktur + parameter sendiri); vendor SDK byte-for-byte kit (SHA
  `9677370b…`), dikecualikan dari authorship oleh rules.
