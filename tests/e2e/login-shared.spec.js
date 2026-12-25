import { test, expect } from "@playwright/test";

// ログイン画面は全アプリ共通の部品（exally-login.js）。
// ★製品名と色は、置いたページが決める（飲み屋＝Castally）。
//   決めていないページでは今までどおり Exally・緑のまま＝他のアプリは変わらない。
// 「言い方・並び・幅」は全アプリで同じ。それをここで固定する。
// 本物のクラウドには繋がない（偽のクラウド tests/e2e/fake-supabase.js を差し込む）。
// ★このrepoは飲み屋だけなので、ここで見るのは飲み屋の画面だけ。
//   他アプリ側の同じ確認は、それぞれのrepoが自分で持つ。

const APPS = [{ name: "売上管理", url: "/nomiya-uriage.html" }];

async function openLogin(page, url) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
  await page.addInitScript(() => (window.__FAKE_NO_SESSION__ = true));
  await page.addInitScript({ path: "tests/e2e/fake-supabase.js" });
  await page.goto(url, { waitUntil: "load" });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await expect(page.locator("#loginOv")).toHaveClass(/open/);
  return errors;
}

test.describe("ログイン画面（全アプリ共通）", () => {
  for (const app of APPS) {
    test(`${app.name}: 同じ見た目・同じ言い方で出る`, async ({ page }) => {
      const errors = await openLogin(page, app.url);

      // 出るものと並び順が全アプリで同じ（製品名の出し方だけアプリごと）
      // 飲み屋は文字入りのロゴ画像。字のときは .login-logo に製品名が出る。
      await expect(page.locator("#loginOv .login-mark")).toHaveAttribute("alt", "Castally");
      await expect(page.locator("#loginOv .login-title")).toHaveText(app.name); // ここだけアプリ名
      // 「新しいパスワードを決めてください」も同じ見出しの形なので、1つめを見る
      await expect(page.locator("#loginOv .login-sub").first()).toHaveText("メールでログイン");
      await expect(page.locator("#loginEmail")).toHaveAttribute("placeholder", "メールアドレス");
      await expect(page.locator("#loginPass")).toHaveAttribute(
        "placeholder",
        "パスワード（6文字以上）"
      );
      await expect(page.locator("#btnLogin")).toHaveText("ログイン");
      await expect(page.locator("#btnSignup")).toHaveText("新規登録");
      await expect(page.locator("#loginOv .login-mid")).toContainText(
        "はじめての方は、メールとパスワードを"
      );
      await expect(page.locator("#loginOv .login-mid")).toContainText(
        "入力してから新規登録ボタンを押して下さい"
      );

      // 案内は2行のまま（機種任せの折り返しで語の途中で割れない）
      const lines = await page.locator("#loginOv .login-mid").evaluate((el) => {
        const lh = parseFloat(getComputedStyle(el).lineHeight);
        return Math.round(el.getBoundingClientRect().height / lh);
      });
      expect(lines, `${app.name} の案内が2行になっていない`).toBe(2);

      // 幅・余白も同じ（1つの部品が作っているので数字で固定できる）。
      // ★幅は「380か、画面が狭ければ画面いっぱいまで」。iPhoneの幅（390）で試したとき
      //   380で固定していると、正しく縮んでいるのに赤くなる。
      const box = await page.locator("#loginOv .login-card").evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          w: Math.round(r.width),
          want: Math.min(380, window.innerWidth - 36),
          radius: cs.borderRadius,
          pad: cs.paddingTop,
        };
      });
      expect({ w: box.w, radius: box.radius, pad: box.pad }).toEqual({
        w: box.want,
        radius: "20px",
        pad: "26px",
      });

      expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
    });

    test(`${app.name}: 入れ間違いの言い方も同じ`, async ({ page }) => {
      const errors = await openLogin(page, app.url);

      await page.locator("#btnLogin").click();
      await expect(page.locator("#loginErr")).toHaveText("メールとパスワードを入れてください");

      await page.locator("#loginEmail").fill("mama@snack.example");
      await page.locator("#loginPass").fill("himitsu123");
      await page.locator("#btnLogin").click();
      await expect(page.locator("#loginErr")).toHaveText("メールかパスワードが違います");

      await page.locator("#loginPass").fill("123");
      await page.locator("#btnSignup").click();
      await expect(page.locator("#loginErr")).toHaveText(
        "メールと、6文字以上のパスワードを入れてください"
      );
      expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
    });
  }

  test("売上管理: 登録して入れて、開き直すと自動で入る", async ({ page }) => {
    const errors = await openLogin(page, "/nomiya-uriage.html");
    await page.locator("#loginEmail").fill("mama@snack.example");
    await page.locator("#loginPass").fill("himitsu123");
    await page.locator("#btnSignup").click();

    await expect(page.locator("#loginOv")).not.toHaveClass(/open/);
    await expect(page.locator("#scr-input")).toBeVisible();

    await page.reload({ waitUntil: "load" });
    await expect(page.locator("#scr-input")).toBeVisible();
    await expect(page.locator("#loginOv")).not.toHaveClass(/open/);
    expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
  });
});

/* ★パスワードを作り直すメールのリンクから来た人の道（2026-08-07・作り直し 2026-12-25）
   前は「今この端末に入っている人」のパスワードを変えていた＝札を出したまま別のタブで
   B が入ると、B のパスワードが変わった。今は「リンクの券」で直に送る。
   だから試験は ★だれの券で送ったか★ を見る。 */
test.describe("パスワードを作り直すリンクから来たとき", () => {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const MAIL = "店ママ@example.invalid"; // 日本語でも字が化けないこと
  const TOKEN = `${b64({ alg: "HS256" })}.${b64({ sub: "u-a", email: MAIL })}.c2ln`;
  const LINK = `?pwreset=1#access_token=${TOKEN}&expires_in=3600&type=recovery`;
  const DEAD = "?pwreset=1#error=access_denied&error_code=otp_expired";

  // who＝この端末に今入っている人。倉庫の PUT は answers の順に答える（無くなったら200）
  async function open(page, url, { who = "", answers = [], delay = 0 } = {}) {
    const w = { errors: [], puts: [] };
    page.on("pageerror", (e) => w.errors.push(String(e)));
    await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
    await page.route(/\/auth\/v1\/user$/, async (r) => {
      const q = r.request();
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*, authorization",
        "access-control-allow-methods": "*",
      };
      if (q.method() === "OPTIONS") return r.fulfill({ status: 200, headers });
      const h = await q.allHeaders();
      w.puts.push({ by: h.authorization, key: !!h.apikey, body: q.postDataJSON() });
      if (delay) await new Promise((f) => setTimeout(f, delay));
      const a = answers.length ? answers.shift() : { status: 200 };
      if (a.status === 0) return r.abort();
      return r.fulfill({ status: a.status, headers, json: a.json || {} });
    });
    await page.addInitScript((me) => {
      const res = (d, e) => Promise.resolve({ data: d, error: e || null });
      const session = () => (me ? { user: { id: me, email: me + "@example.invalid" } } : null);
      window.__READS = 0;
      window.supabase = {
        createClient() {
          window.__URL_AT_CREATE = location.href; // 部品がリンクを読める状態だったか
          return {
            auth: {
              // __stuck＝人は残っているのに、確かめ直しだけ転ぶ（error＝返事で・throw＝投げて）
              getSession: () => {
                const stuck = localStorage.getItem("__stuck");
                if (stuck === "throw") return Promise.reject(new Error("Failed to fetch"));
                if (stuck) return res({ session: null }, { message: "Failed to fetch" });
                return res({ session: session() });
              },
              getUser: () => res(session() || { user: null }),
              updateUser: () => {
                window.__UPDATED = true; // 「今入っている人」で送る道。通ってはいけない
                return res({ user: { id: me } });
              },
              signOut: () => res({}),
              resetPasswordForEmail: () => res({}),
              onAuthStateChange: (cb) => {
                window.__FIRE = cb;
                return { data: { subscription: { unsubscribe() {} } } };
              },
            },
            from: () => {
              window.__READS++;
              const q = { then: (f) => res([]).then(f), maybeSingle: () => res(null) };
              q.select = q.eq = q.range = q.insert = q.upsert = () => q;
              return q;
            },
          };
        },
      };
    }, who);
    await page.goto(url, { waitUntil: "load" });
    return w;
  }
  const decide = async (page, pw) => {
    await page.locator("#loginNew").fill(pw);
    await page.locator("#btnNewPass").click();
  };

  for (const [name, PAGE] of [
    ["売上管理", "/nomiya-uriage.html"],
    ["管理", "/castally-admin.html"],
  ]) {
    test(`★${name}: リンクの券で送る・決めたらログイン欄へ`, async ({ page }) => {
      const w = await open(page, PAGE + LINK);
      await expect(page.locator("#loginReset")).toBeVisible();
      await expect(page.locator("#loginPass"), "ふだんのログイン欄が出たまま").toBeHidden();
      await expect(page.locator("#loginWho"), "だれの分か出ない").toHaveText(MAIL);
      expect(await page.evaluate(() => window.__URL_AT_CREATE), "部品にリンクを読ませた").toMatch(
        /\.html$/
      );
      // 短いパスワードは断る
      await decide(page, "12345");
      await expect(page.locator("#loginResetErr")).toContainText("6文字以上");
      expect(w.puts).toEqual([]);
      await decide(page, "newpass123");
      await expect(page.locator("#loginErr")).toHaveText(
        "パスワードを決めました。 新しいパスワードで入ってください"
      );
      expect(w.puts, "リンクの券で1回だけ送っていない").toEqual([
        { by: "Bearer " + TOKEN, key: true, body: { password: "newpass123" } },
      ]);
      expect(await page.evaluate(() => window.__UPDATED), "今入っている人で送った").toBe(undefined);
      await expect(page.locator("#loginEmail")).toBeVisible();
      await expect(page.locator("#loginEmail")).toHaveValue(MAIL);
      await expect(page.locator("#loginReset")).toBeHidden();
      // 終わった札は、開き直しても戻らない
      await page.reload({ waitUntil: "load" });
      await expect(page.locator("#loginEmail")).toBeVisible();
      await expect(page.locator("#loginErr")).toHaveText("");
      expect(w.errors).toEqual([]);
    });

    test(`★${name}: 別の人が入っている端末でも、その人に触らない`, async ({ page }) => {
      const w = await open(page, PAGE + LINK, { who: "u-b" });
      await expect(page.locator("#loginReset")).toBeVisible();
      await page.waitForTimeout(300);
      expect(await page.evaluate(() => window.__READS), "札の裏でデータを読んだ").toBe(0);
      await decide(page, "newpass123");
      await expect(page.locator("#loginDoneMsg")).toContainText("パスワードを決めました");
      await expect(page.locator("#loginDoneMsg")).toContainText("u-b@example.invalid");
      await expect(page.locator("#loginEmail"), "入っている人を押し出す欄が出た").toBeHidden();
      expect(w.puts.map((p) => p.by)).toEqual(["Bearer " + TOKEN]);
      expect(await page.evaluate(() => window.__UPDATED)).toBe(undefined);
      await page.locator("#btnDone").click();
      await expect(page.locator("#loginOv"), "元の画面に戻れない").toBeHidden();
      expect(w.errors).toEqual([]);
    });

    test(`${name}: 決めた本人が入ったままなら、ログイン欄を出す`, async ({ page }) => {
      const w = await open(page, PAGE + LINK, { who: "u-a" });
      await decide(page, "newpass123");
      await expect(page.locator("#loginErr")).toContainText("パスワードを決めました");
      await expect(page.locator("#loginEmail")).toBeVisible();
      expect(w.errors).toEqual([]);
    });

    for (const how of ["error", "throw"]) {
      test(`★${name}: 残っている人を確かめられない時（${how}）は、ログイン欄を出さない`, async ({
        page,
      }) => {
        const w = await open(page, PAGE + LINK, { who: "u-b" });
        const MADA = "B-mada"; // B の、まだ送れていない売上
        await page.evaluate(
          ([how, id]) => {
            const t = "2026-12-02T00:00:00.000Z";
            const sale = { id, date: "2026-12-02", name: id, people: 1, amount: 500, pay: "cash" };
            localStorage.setItem("__stuck", how);
            localStorage.setItem("sb-test-auth-token", "{}");
            localStorage.setItem("nomiya_account_v1", "u-b");
            localStorage.setItem(
              "nomiya_sales_v1",
              JSON.stringify([{ ...sale, receipt: "none", crew: [], createdAt: t, updatedAt: t }])
            );
          },
          [how, MADA]
        );
        const local = () => page.evaluate(() => localStorage.getItem("nomiya_sales_v1") || "");
        await decide(page, "newpass123");
        const msg = page.locator("#loginDoneMsg");
        await expect(msg).toContainText("パスワードを決めました");
        await expect(msg).toContainText("つながらない");
        await expect(page.locator("#loginEmail"), "残っている人を押し出す欄が出た").toBeHidden();
        expect(await local()).toContain(MADA);
        // まだ転ぶ間は、何度開き直しても同じ
        await page.locator("#btnDone").click();
        await page.waitForLoadState("load");
        await expect(msg).toContainText("つながらない");
        // 抜け道：ログイン欄は出さずに閉じる。未送信は残る
        await page.locator("#btnStay").click();
        if (PAGE.includes("admin")) {
          await page.waitForURL(/nomiya-uriage\.html$/);
          await page.locator("#btnStay").click();
        }
        await expect(page.locator("#loginOv")).toBeHidden();
        await page.evaluate(() => document.getElementById("btnLogout").click());
        await page.waitForTimeout(200);
        await expect(page.locator("#loginOv"), "未送信が在るのにログアウトした").toBeHidden();
        expect(await local()).toContain(MADA);
        // つながったら、今まで通り B の知らせへ
        await page.evaluate(() => localStorage.removeItem("__stuck"));
        await page.reload({ waitUntil: "load" });
        await expect(msg).toContainText("u-b@example.invalid");
        await expect(page.locator("#btnStay")).toBeHidden();
        await page.locator("#btnDone").click();
        await expect(page.locator("#loginOv")).toBeHidden();
        expect(await local()).toContain(MADA);
        // 知らせは1回だけ
        await page.reload({ waitUntil: "load" });
        await expect.poll(() => page.evaluate(() => window.__READS)).toBeGreaterThan(0);
        await expect(page.locator("#loginOv")).toBeHidden();
        expect(w.errors).toEqual([]);
      });
    }

    test(`${name}: 残っていたログインが本当に切れていたら、すぐログイン欄を出す`, async ({
      page,
    }) => {
      const w = await open(page, PAGE + LINK);
      // 部品が端末の控えを消した後の形（error は返るが、だれも残っていない）
      await page.evaluate(() => localStorage.setItem("__stuck", "error"));
      await decide(page, "newpass123");
      await expect(page.locator("#loginErr")).toContainText("パスワードを決めました");
      await expect(page.locator("#loginEmail")).toHaveValue(MAIL);
      expect(w.errors).toEqual([]);
    });

    test(`★${name}: 使えないリンク・印だけ・合図だけでは札を出さない`, async ({ page }) => {
      const w = await open(page, PAGE + DEAD);
      for (const url of [DEAD, "?pwreset=1", "?pwreset=1#type=recovery"]) {
        await page.goto("about:blank");
        await page.goto(PAGE + url, { waitUntil: "load" });
        await expect(page.locator("#loginErr"), url).toContainText("このリンクは使えません");
        await expect(page.locator("#loginEmail"), url).toBeVisible();
        await expect(page.locator("#loginReset"), url).toBeHidden();
        expect(page.url(), "URL にゴミが残っている").toMatch(/\.html$/);
      }
      await page.evaluate(() => window.__FIRE && window.__FIRE("PASSWORD_RECOVERY", {}));
      await page.waitForTimeout(200);
      await expect(page.locator("#loginReset"), "別のタブの合図で札が出た").toBeHidden();
      expect(w.errors).toEqual([]);
    });

    test(`★${name}: 入っている人は、使えないリンクで塞がない`, async ({ page }) => {
      const w = await open(page, PAGE + DEAD, { who: "u-b" });
      await expect.poll(() => page.evaluate(() => window.__READS)).toBeGreaterThan(0);
      await expect(page.locator("#loginOv")).toBeHidden();
      expect(page.url()).toMatch(/\.html$/);
      expect(w.errors).toEqual([]);
    });

    test(`${name}: 切れた券は訳を言ってログイン欄へ・つながらない時は札が残る`, async ({
      page,
    }) => {
      const w = await open(page, PAGE + LINK, {
        answers: [{ status: 0 }, { status: 429 }, { status: 500 }, { status: 401 }],
      });
      for (let n = 1; n <= 3; n++) {
        await decide(page, "newpass" + n);
        await expect.poll(() => w.puts.length).toBe(n);
        await expect(page.locator("#loginResetErr")).toContainText("つながりませんでした");
        await expect(page.locator("#btnNewPass")).toBeEnabled();
      }
      await page.reload({ waitUntil: "load" });
      await expect(page.locator("#loginReset"), "読み直したら札が消えた").toBeVisible();
      await decide(page, "newpass4");
      await expect(page.locator("#loginErr")).toContainText("このリンクは使えません");
      await expect(page.locator("#loginEmail")).toBeVisible();
      expect(w.errors).toEqual([]);
    });
  }

  test("返事だけ失われて押し直しても、決まったと言う（same_password）", async ({ page }) => {
    const same = { status: 422, json: { code: 422, error_code: "same_password", msg: "x" } };
    const weak = { status: 422, json: { code: 422, error_code: "weak_password", msg: "x" } };
    await open(page, "/nomiya-uriage.html" + LINK, { answers: [weak, { status: 0 }, same] });
    await decide(page, "newpass123");
    await expect(page.locator("#loginResetErr")).toContainText("うまくいきませんでした");
    await decide(page, "newpass123");
    await expect(page.locator("#loginResetErr")).toContainText("つながりませんでした");
    await decide(page, "newpass123");
    await expect(page.locator("#loginErr")).toContainText("パスワードを決めました");
  });

  test("二度押しても送るのは1回・送る間は押せない", async ({ page }) => {
    const w = await open(page, "/nomiya-uriage.html" + LINK, { delay: 500 });
    await page.locator("#loginNew").fill("newpass123");
    await page.evaluate(() => {
      const b = document.getElementById("btnNewPass");
      b.click();
      b.click();
      document
        .getElementById("loginNew")
        .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    });
    await expect(page.locator("#btnNewPass")).toBeDisabled();
    await expect(page.locator("#loginErr")).toContainText("パスワードを決めました");
    expect(w.puts.length).toBe(1);
  });

  test("★使わない人は「やめる」で抜けられる・券も捨てる", async ({ page }) => {
    const w = await open(page, "/nomiya-uriage.html" + LINK, { who: "u-b" });
    await page.locator("#btnResetQuit").click();
    await expect(page.locator("#loginOv")).toBeHidden();
    await page.reload({ waitUntil: "load" });
    await expect.poll(() => page.evaluate(() => window.__READS)).toBeGreaterThan(0);
    await expect(page.locator("#loginOv"), "捨てた札が戻ってきた").toBeHidden();
    expect(w.puts).toEqual([]);
  });

  test("★メールの戻り先に、自分の目印を付けて送っている", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
    await page.addInitScript(() => {
      window.__BACK = null;
      const res = (d, e) => Promise.resolve({ data: d, error: e || null });
      window.supabase = {
        createClient() {
          return {
            auth: {
              getSession: () => res({ session: null }),
              getUser: () => res({ user: null }),
              updateUser: () => res({ user: { id: "u1" } }),
              signInWithPassword: () => res(null, { message: "Invalid login credentials" }),
              signUp: () => res({ user: { id: "u1" } }),
              signOut: () => res({}),
              onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
              resetPasswordForEmail: (email, opt) => {
                window.__BACK = opt && opt.redirectTo;
                return res({});
              },
            },
            from: () => ({
              select: function () {
                return this;
              },
              eq: function () {
                return this;
              },
              maybeSingle: () => res(null),
              then: (f) => res([]).then(f),
            }),
          };
        },
      };
    });
    await page.goto("/nomiya-uriage.html");
    await expect(page.locator("#loginOv")).toHaveClass(/open/);
    await page.locator("#loginEmail").fill("mama@snack.example");
    await page.locator("#btnForgot").click();
    await page.waitForTimeout(400);
    const back = await page.evaluate(() => window.__BACK);
    expect(back, "「パスワードを忘れた」を押しても送っていない").toBeTruthy();
    expect(back, "戻り先に目印が付いていない").toContain("pwreset=1");
    expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
  });

  test("ふつうに開いたときは、新しいパスワードの欄は出ない", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
    await page.addInitScript({ path: "tests/e2e/fake-supabase.js" });
    await page.goto("/nomiya-uriage.html");
    await page.waitForTimeout(600);
    await expect(page.locator("#loginReset")).toBeHidden();
    expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
  });
});

/* ★向こうの言葉（英語）を、そのまま店の人に見せない（司さん指摘 2026-08-07）
   実機に出た：「For security purposes, you can only request this after 53 seconds.」
   知らない英語が増えるたびに読めない画面になるので、最後の砦を入れた。 */
test.describe("エラーの言い方は必ず日本語", () => {
  test("★英語のまま出さない（知らない言い方でも日本語に落とす）", async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
    await page.addInitScript({ path: "tests/e2e/fake-supabase.js" });
    await page.goto("/nomiya-uriage.html");
    await page.waitForTimeout(400);
    const out = await page.evaluate(() => {
      const list = [
        "For security purposes, you can only request this after 53 seconds.",
        "Email rate limit exceeded",
        "Too many requests",
        "Unable to validate email address: invalid format",
        "Token has expired or is invalid",
        "Invalid login credentials",
        "Password should be at least 6 characters",
        "Something nobody has ever seen before",
        "",
      ];
      return list.map((m) => ({ in: m, out: window.ExallyLogin.friendly({ message: m }) }));
    });
    for (const r of out) {
      expect(/[぀-ヿ一-鿿]/.test(r.out), `英語のまま出ている: 「${r.in}」→「${r.out}」`).toBe(true);
    }
    // 「あと何秒」は、その秒数をそのまま伝える
    const wait = out.find((r) => r.in.includes("53 seconds"));
    expect(wait.out).toContain("53秒");
    expect(wait.out).toContain("もう一度");
    expect(errors, `pageerror: ${errors.join(" | ")}`).toEqual([]);
  });

  test("今までの言い方は変えない（他のアプリの画面を壊さない）", async ({ page }) => {
    await page.route(/cdn\.jsdelivr\.net/, (r) => r.abort());
    await page.addInitScript({ path: "tests/e2e/fake-supabase.js" });
    await page.goto("/nomiya-uriage.html");
    await page.waitForTimeout(400);
    const f = (m) => page.evaluate((x) => window.ExallyLogin.friendly({ message: x }), m);
    expect(await f("Invalid login credentials")).toBe("メールかパスワードが違います");
    expect(await f("User already registered")).toContain("もう登録されています");
    expect(await f("Failed to fetch")).toContain("電波");
    // 日本語で来た物は、そのまま通す
    expect(await f("すでに使われています")).toBe("すでに使われています");
  });
});
