class HoldingCalculations {
  static get(assetName, field, transactionRows, descriptions, terms) {
    const assets = Assets.parseRanges(descriptions, terms);
    const headers = transactionRows[0];
    const columns = {
      accruedInterest: headers.indexOf(Transactions.accruedInterestHeader),
      positionId: headers.indexOf(Transactions.idHeader)
    };
    const transactions = transactionRows
      .slice(1)
      .map((row, index) => (row[1] === assetName ? Transactions.parseRow(row, index + 2, columns) : null))
      .filter(Boolean);
    if (transactions.length === 0) return field === "openDate" ? "" : 0;
    const replay = new LedgerReplay(transactions, assets).run();
    if (replay.errors.length) throw new Error(LedgerReplay.describeErrors(replay.errors));
    const holding = new HoldingSnapshots(replay.ledgerRows, assets, [], replay.transactions).snapshotCurrentHoldings()[0];
    return holding[field];
  }
}
