class PortfolioMenu {
  static get title() {
    return "Portfolio";
  }

  static get items() {
    return [
      {
        label: "Rebuild",
        items: [
          { label: "1. Portfolio Data", functionName: "rebuildPortfolioData" },
          { label: "2. Portfolio", functionName: "rebuildPortfolio" },
          { label: "3. Performance", functionName: "updatePerformance" }
        ]
      },
      { label: "Record Portfolio Data", functionName: "recordPortfolioData" },
      { label: "Refresh Prices", functionName: "refreshPrices", isQuiet: true }
    ];
  }

  static get log() {
    return Logger.create("Application.Menu.PortfolioMenu");
  }

  static run(action) {
    const item = PortfolioMenu.items.flatMap((item) => item.items || [item]).find(({ functionName }) => functionName === action.name);
    return Logger.run(item.label, () => PortfolioMenu.runAction_(action), {
      isQuiet: item.isQuiet
    });
  }

  static runAction_(action) {
    let result;

    try {
      result = action();
    } catch (error) {
      throw PortfolioMenu.addLocation_(error);
    }

    if (result) PortfolioMenu.log.information("run", result);
    return result;
  }

  static addLocation_(error) {
    if (!(error instanceof TypeError) && !(error instanceof ReferenceError)) return error;
    return new Error(`${error.message}${Logger.describeLocation(error, 4)}`);
  }

  static open() {
    const ui = SpreadsheetApp.getUi();
    const menu = ui.createMenu(PortfolioMenu.title);
    for (const { label, functionName, items } of PortfolioMenu.items) {
      if (!items) {
        menu.addItem(label, functionName);
        continue;
      }
      const submenu = ui.createMenu(label);
      for (const item of items) submenu.addItem(item.label, item.functionName);
      menu.addSubMenu(submenu);
    }
    menu.addToUi();
  }

  static rebuildPortfolioData() {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const log = PortfolioMenu.log;
    const data = new PortfolioData(spreadsheet);
    log.information("rebuildPortfolioData", "Copying Portfolio Data before anything else is done.");
    const backup = data.backUp();

    log.information("rebuildPortfolioData", "Checking the transactions and loading the ledger.");
    const inputs = LedgerReplay.load(spreadsheet, { isValidated: true });

    log.information("rebuildPortfolioData", "Working out Portfolio Data from the ledger and the prices.");
    const update = data.update(inputs, { isRestatement: true });

    return (
      `Portfolio Data rebuilt through ${Dates.formatDisplay(update.lastDate)}: ${update.priceCount} price ` +
      `and ${update.fxCount} FX observations added; ${PortfolioMenu.describeDataRows_(update)}.` +
      `${PortfolioData.describeProvisional(update.provisionalRowCount)} ` +
      `${PortfolioMenu.describeBackup_(backup)} Next run Portfolio > Rebuild > 2. Portfolio.`
    );
  }

  static rebuildPortfolio() {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const inputs = LedgerReplay.load(spreadsheet, { isValidated: true });
    const stored = new PortfolioData(spreadsheet).readValuations();
    const observations = [...PortfolioData.buildRecordedObservations(stored, inputs.assets), ...inputs.valuations];
    const result = Portfolio.rebuild(spreadsheet, inputs, observations);
    return `${result} Next run Portfolio > Rebuild > 3. Performance.`;
  }

  static describeDataRows_({ valuations, rowsWritten }) {
    const total = valuations.length;
    return rowsWritten === 0
      ? `all ${total} Portfolio Data rows already matched, so none were written`
      : `${rowsWritten} of ${total} Portfolio Data rows were written, the rest already matched`;
  }

  static describeBackup_(backup) {
    return backup
      ? `The sheet as it was is kept in "${backup}", to delete when you are happy.`
      : "No copy of Portfolio Data was made, as it had no rows.";
  }

  static refreshPrices() {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    const time = new Date();
    new Assets(spreadsheet).cacheCurrentPrices(time);
    Portfolio.openExisting(spreadsheet).recordRefreshTime(time);
  }

  static recordPortfolioData() {
    return PortfolioData.record(SpreadsheetApp.getActiveSpreadsheet());
  }

  static updatePerformance() {
    return Performance.update(SpreadsheetApp.getActiveSpreadsheet());
  }
}
