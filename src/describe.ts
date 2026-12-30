import type { Item } from "./graph";

// Prefer explicit file documentation. Ignore incidental comments inside functions.
export function describe(
  info: Item,
  text: string,
  defs: Item[],
  classes: string[],
  includes: number,
) {
  const preamble = text.slice(
    0,
    Math.min(3000, (text.indexOf("{") + 1 || 3001) - 1),
  );
  const comments = preamble
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter((x) => /^(\/\/|\/\*|\*)/.test(x))
    .map((x) => x.replace(/^[\s/*!]+|[\s*/]+$/g, ""));
  const brief = comments
    .map(
      (x) =>
        x.match(
          /^(?:[@\\]brief|文件功能|文件说明|文件用途|本文件(?:用于|负责)?|模块功能|功能说明|用途)\s*[：:]?\s*(.+)/i,
        )?.[1],
    )
    .find(Boolean);
  const short = (s: string) => {
    const part = s.split(/[。；;！]/)[0].trim();
    return part.length > 16 ? part.slice(0, 15) + "…" : part;
  };
  if (brief && short(brief)) return short(brief);
  const name = info.name.replace(/\.[^.]+$/, "").toLowerCase();
  const compact = name.replace(/[_-]+/g, "");
  if (info.entry)
    return /server/.test(name)
      ? "服务端入口"
      : /client/.test(name)
        ? "客户端入口"
        : "程序入口";
  const header = /\.(h|hpp|hxx|hh|inl)$/i.test(info.name);
  const comment =
    comments.find(
      (s) =>
        /^(负责|用于|实现|提供|处理|管理|读取|保存|显示|定义|声明|封装)/.test(
          s,
        ) && /[\u4e00-\u9fff]/.test(s),
    ) ??
    comments.find(
      (s) =>
        /[\u4e00-\u9fff]{2,}/.test(s) &&
        s.length <= 28 &&
        !/^([@\\]|copyright|license|author|date|version|todo|fixme|note|warning|pragma|ifdef|ifndef|define|include|作者|日期|时间|版本|版权|创建|修改|学号|姓名|班级)/i.test(
          s,
        ),
    );
  if (comment && short(comment)) return short(comment);
  const roles: [RegExp, string][] = [
    [/^mainwindow$/, "主窗口界面"],
    [/^(login|signin)(window|page|dialog|widget|view|dlg)$/, "登录界面"],
    [
      /^(product|goods|market|shop)(window|page|dialog|widget|view)$/,
      "商品展示界面",
    ],
    [/^(order|trade|cart)(window|page|dialog|widget|view)$/, "交易订单界面"],
    [/^(account|user|profile)(page|window|dialog|widget|view)$/, "账户界面"],
    [/^(login|auth|authentication)$/, "登录与身份验证"],
    [/^(database|db|storage|datastore|sqlite)(helper|manager)?$/, "数据存储"],
    [/^file(manager|helper|util|io)$/, "文件管理"],
    [/^log(ger|ging)?$/, "日志记录"],
    [/^user(service|manager|dao|repo|controller)$/, "用户业务处理"],
    [/^product(service|manager|dao|repo|controller)$/, "商品业务处理"],
    [/^order(service|manager|dao|repo|controller)$/, "订单业务处理"],
    [/^(tcp|udp|http|ws|network|net)?server$/, "服务端处理"],
    [/^(tcp|udp|http|ws|network|net)?client$/, "客户端通信"],
    [/^(config|settings|preferences|options)$/, "配置管理"],
    [/^models?$/, "数据模型"],
    [/^protocol$/, "通信协议"],
    [/^(utils?|common|helpers?|tools?)$/, "通用工具"],
  ];
  const known = roles.find(([re]) => re.test(compact))?.[1];
  if (known) return known + (header ? "声明" : "");
  const actions: Record<string, string> = {
    login: "用户登录",
    logout: "退出登录",
    registeruser: "注册用户",
    finduser: "查找用户",
    loadproducts: "加载商品",
    browse: "浏览内容",
    readdata: "读取数据",
    savedata: "保存数据",
    writedata: "写入数据",
    searchproduct: "搜索商品",
    verifypassword: "校验密码",
    initui: "初始化界面",
    setupui: "构建界面",
  };
  if (classes.length)
    return short(
      "定义 " + classes[0] + (classes.length > 1 ? " 等类型" : " 类型"),
    );
  if (defs.length) {
    const first = defs[0].name,
      owner = first.split("::").slice(-2, -1)[0];
    if (owner && defs.every((d) => d.name.includes(owner + "::")))
      return short("实现 " + owner + " 方法");
    const symbol = first.split("::").pop()!;
    const key = symbol.toLowerCase().replace(/_/g, "");
    return short(
      actions[key] ??
        "定义 " + symbol + (defs.length > 1 ? " 等函数" : "()"),
    );
  }
  if (header && /\w+\s*\([^{};]*\)\s*;/.test(text)) return "函数接口声明";
  if (/\b(?:enum|typedef|using)\s/.test(text)) return "类型定义";
  if (/^\s*#\s*define\s+\w+/m.test(text)) return "宏与常量定义";
  if (includes) return "引入依赖头文件";
  return !text.trim() ? "空文件" : header ? "头文件声明" : "用途待补充";
}
