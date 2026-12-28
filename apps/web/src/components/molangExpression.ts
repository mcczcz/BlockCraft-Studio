export type Expression = { op: string; args: Expression[]; value?: string };
export const literal = (value: string): Expression => ({ op: "value", args: [], value });

export const operators: Record<string, string> = {
  "&&": "同时满足", "||": "任一满足", "==": "等于", "!=": "不等于",
  ">": "大于", ">=": "大于等于", "<": "小于", "<=": "小于等于",
  "+": "相加", "-": "相减", "*": "相乘", "/": "相除",
};
export const functions: Record<string, [string, ...string[]]> = {
  "math.sin": ["正弦", "角度"], "math.cos": ["余弦", "角度"],
  "math.abs": ["绝对值", "数值"], "math.floor": ["向下取整", "数值"],
  "math.ceil": ["向上取整", "数值"], "math.round": ["四舍五入", "数值"],
  "math.sqrt": ["平方根", "数值"], "math.pow": ["乘方", "底数", "指数"],
  "math.min": ["取较小值", "数值 A", "数值 B"], "math.max": ["取较大值", "数值 A", "数值 B"],
  "math.clamp": ["限制范围", "输入", "下限", "上限"],
  "math.lerp": ["线性插值", "起点", "终点", "进度"],
  "math.random": ["随机数", "最小值", "最大值"],
};
export function formatExpression({ op, args, value }: Expression): string {
  if (op === "value") return value?.trim() ?? "";
  const parts = args.map(formatExpression);
  if (op === "?:") return "(" + parts[0] + " ? " + parts[1] + " : " + parts[2] + ")";
  if (op === "!" || op === "neg") return (op === "!" ? "!" : "-") + "(" + parts[0] + ")";
  if (Object.hasOwn(operators, op)) return "(" + parts.join(" " + op + " ") + ")";
  return op + "(" + parts.join(", ") + ")";
}

// Only decompose complete, supported expressions. Scripts and unknown calls stay verbatim.
const precedence = [["||"], ["&&"], ["==", "!="], ["<", ">", "<=", ">="], ["+", "-"], ["*", "/"]];
const atom = /^(?:\d+(?:\.\d*)?|\.\d+|'[^']*'|true|false|(?:q|query|v|variable|t|temp|c|context)\.[a-z_]\w*)$/i;
const lookup = /^(?:query|q)\.(?:property|block_state|has_tag|is_name_any)$/i;

export function parseExpression(source: string) {
  const returned = /^\s*return\s+([\s\S]+?)\s*;\s*$/i.exec(source);
  const input = (returned?.[1] ?? source).trim();
  const tokens = input.match(/'[^']*'|[a-z_][\w.]*|\d+(?:\.\d*)?|\.\d+|&&|\|\||==|!=|>=|<=|\S/gi) ?? [];
  let pos = 0;
  function take(text: string) {
    if (tokens[pos] !== text) return false;
    pos++;
    return true;
  }
  function expect(text: string) {
    if (!take(text)) throw new Error(text);
  }
  function primary(): Expression {
    if (take("(")) {
      const result = read();
      expect(")");
      return result;
    }
    const token = tokens[pos++];
    if (!token) throw new Error("缺少值");
    if (token === "!" || token === "-")
      return { op: token === "!" ? "!" : "neg", args: [primary()] };
    if (take("(")) {
      const op = token.toLowerCase();
      if (lookup.test(op)) {
        const name = tokens[pos++] ?? "";
        if (!/^'[^']*'$/.test(name)) throw new Error("缺少名称");
        expect(")");
        return literal(token + "(" + name + ")");
      }
      if (!Object.hasOwn(functions, op)) throw new Error("未知函数");
      const args = [read()];
      while (take(",")) args.push(read());
      expect(")");
      if (args.length !== functions[op]!.length - 1) throw new Error("参数数量");
      return { op, args };
    }
    if (!atom.test(token)) throw new Error("未知值");
    return literal(token);
  }
  function read(level = 0): Expression {
    const ops = precedence[level];
    if (!ops) return primary();
    let left = read(level + 1);
    while (ops.includes(tokens[pos] ?? "")) {
      const op = tokens[pos++]!;
      left = { op, args: [left, read(level + 1)] };
    }
    if (!level && take("?")) {
      const yes = read();
      expect(":");
      return { op: "?:", args: [left, yes, read()] };
    }
    return left;
  }
  try {
    const tree = read();
    if (pos === tokens.length) return { tree, returned: !!returned };
  } catch {
    return undefined;
  }
}
