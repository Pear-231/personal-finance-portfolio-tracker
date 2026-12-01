class PortfolioRecentReturns {
  constructor(rows, assets, { portfolioSheet = "", dataSheet = PortfolioData.sheetName } = {}) {
    this.rows = rows;
    this.assets = assets;
    this.portfolioSheet = portfolioSheet ? `${PortfolioRecentReturns.quoteSheet_(portfolioSheet)}!` : "";
    this.dataSheet = `${PortfolioRecentReturns.quoteSheet_(dataSheet)}!`;
  }

  build() {
    return this.rows.flatMap((row, index) =>
      this.assets.has(row[0])
        ? [
            {
              row: index + 2,
              column: Portfolio.getColumn(Portfolio.oneDayReturnHeader),
              formulas: [0, 1, 3].flatMap((months, period) => [
                this.buildFormula_(row, index + 2, months, false),
                this.buildFormula_(row, index + 2, months, true, Portfolio.getIndex(Portfolio.oneDayReturnHeader) + period * 2)
              ])
            }
          ]
        : []
    );
  }

  buildFormula_(row, sheetRow, months, isPercentage, amountIndex) {
    const label = row[0];
    const isDerivative = Assets.isDerivative(this.assets.get(label));
    const source = (field) => {
      const letter = SheetTable.getColumnLetter(PortfolioData.columns.indexOf(field));
      return `${this.dataSheet}$${letter}$2:$${letter}`;
    };
    const data = (field) => `INDEX(history,,${PortfolioData.columns.indexOf(field) + 1})`;
    const cell = (column, at = sheetRow) => `${this.portfolioSheet}$${column}${at}`;
    const selector = `${source("asset")}=${cell("A")}`;
    const empty = `{0,"","",0,0,0,0,0,0,0,0,0,0,0,0,0,0,FALSE}`;
    const bindings = [
      "asOf",
      "TODAY()",
      "startDay",
      months === 0 ? "asOf-1" : `EDATE(asOf,-${months})`,
      "recordedDay",
      `INT(MAXIFS(${source("date")},${source("date")},"<"&(asOf+1)))`,
      "history",
      `IFNA(SORT(FILTER(${this.dataSheet}$A$2:$R,${source("date")}>=EDATE(asOf,-3)-7,${source("date")}<asOf+1,${selector}),2,TRUE,1,TRUE),${empty})`,
      "days",
      `ARRAYFORMULA(INT(${data("date")}))`,
      "names",
      data("asset"),
      "latestValue",
      `SUMPRODUCT((days=recordedDay)*${data("closeValue")})`,
      "liveReturn",
      `${cell("K")}-latestValue+SUMPRODUCT((days=asOf)*${data("returnAmount")})`
    ];

    const exposure = `ABS(SUMPRODUCT((days=IF(recordedDay=asOf,IFERROR(MAX(FILTER(days,days<asOf)),asOf),recordedDay))*${data("closeQuantity")}*${data("localUnitValue")}*${data("exchangeRate")}))`;
    const holdingBase = isDerivative
      ? exposure
      : `IF(recordedDay=asOf,SUMPRODUCT((days=asOf)*${data("openValue")})+MAX(SUMPRODUCT((days=asOf)*${data("netCashFlow")}),0),latestValue)`;
    if (isPercentage) bindings.push("liveBase", holdingBase);

    let result;
    if (isPercentage) {
      const historical = `IFNA(FILTER(ARRAYFORMULA(1+${data("dailyReturn")}),days>startDay,days<asOf),1)`;
      result = `PRODUCT(${historical})*IF(liveBase>0,1+liveReturn/liveBase,1)-1`;
    } else {
      bindings.push(
        "nextDays",
        "MAP(SEQUENCE(ROWS(names)),LAMBDA(at,IF(at=ROWS(names),asOf,IF(INDEX(names,at+1)=INDEX(names,at),INDEX(days,at+1),asOf))))",
        "missingStart",
        "SUM(MAP(SEQUENCE(ROWS(names)),LAMBDA(at,IF(OR(at=1,INDEX(names,at)<>INDEX(names,MAX(1,at-1))),IF(AND(INDEX(days,at)>startDay+1,INDEX(history,at,4)<>0),1,0),0))))>0",
        "hasGap",
        `SUMPRODUCT((days<asOf)*(days<nextDays-1)*(nextDays>startDay)*(${data("closeQuantity")}<>0))>0`,
        "isProvisional",
        `SUMPRODUCT(((days>startDay)+(days=recordedDay))*(${data("isProvisional")}=TRUE))>0`
      );
      const positionNames = `UNIQUE(VSTACK(names,{${PortfolioRecentReturns.quote_(label)}}))`;
      const labels = `${this.portfolioSheet}$A$2:$A$${this.rows.length + 1}`;
      const quantities = `${this.portfolioSheet}$B$2:$B$${this.rows.length + 1}`;
      const values = `${this.portfolioSheet}$K$2:$K$${this.rows.length + 1}`;
      // Assets rounds displayed holding quantities to six decimal places; cash rows display their balance as one unit.
      bindings.push(
        "positionNames",
        positionNames,
        "unrecordedPosition",
        `SUM(MAP(positionNames,LAMBDA(name,LET(isCash,XLOOKUP(name,Assets!$A$2:$A,Assets!$B$2:$B,"")="${AssetTypes.cash}",recorded,SUMPRODUCT((names=name)*(days=recordedDay)*IF(isCash,${data("closeValue")},${data("closeQuantity")})),current,IF(isCash,SUMIF(${labels},name,${values}),SUMIF(${labels},name,${quantities})),IF(IF(isCash,ABS(current-recorded)>${Numbers.tolerance},ROUND(current,6)<>ROUND(recorded,6)),1,0)))))>0`
      );
      const invalid = ["missingStart", "hasGap", "isProvisional", "unrecordedPosition", `${cell("F")}=""`, `${cell("F")}>startDay`];
      result = `IF(OR(${invalid.join(",")}),"",SUMPRODUCT((days>startDay)*(days<asOf)*${data("returnAmount")})+liveReturn)`;
    }
    const formula = `LET(${bindings.join(",")},${result})`;
    return isPercentage ? `=IF(${cell(SheetTable.getColumnLetter(amountIndex))}="","",${formula})` : `=${formula}`;
  }

  static quote_(value) {
    return `"${String(value).replaceAll(`"`, `""`)}"`;
  }

  static quoteSheet_(value) {
    return `'${String(value).replaceAll("'", "''")}'`;
  }
}
