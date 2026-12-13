export interface SeedInstrument {
  symbol: string;
  exchange: "NSE" | "BSE";
  isin: string;
  name: string;
  segment: "EQ" | "IDX";
  sector: string;
  indexMembership: string;
  tickSize: number;
  lotSize: number;
}

/**
 * Curated master metadata for core Indian indices & liquid NIFTY 50 constituents.
 * Contains ONLY exchange metadata (no prices, no signals).
 */
export const CORE_INDIAN_INSTRUMENTS: SeedInstrument[] = [
  { symbol: "NIFTY 50", exchange: "NSE", isin: "", name: "NIFTY 50 Index", segment: "IDX", sector: "Index", indexMembership: "BENCHMARK", tickSize: 0.05, lotSize: 1 },
  { symbol: "NIFTY NEXT 50", exchange: "NSE", isin: "", name: "NIFTY Next 50 Index", segment: "IDX", sector: "Index", indexMembership: "BENCHMARK", tickSize: 0.05, lotSize: 1 },
  { symbol: "SENSEX", exchange: "BSE", isin: "", name: "BSE SENSEX Index", segment: "IDX", sector: "Index", indexMembership: "BENCHMARK", tickSize: 0.05, lotSize: 1 },
  { symbol: "RELIANCE", exchange: "NSE", isin: "INE002A01018", name: "Reliance Industries Ltd", segment: "EQ", sector: "Energy", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "TCS", exchange: "NSE", isin: "INE467B01029", name: "Tata Consultancy Services Ltd", segment: "EQ", sector: "IT", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "HDFCBANK", exchange: "NSE", isin: "INE040A01034", name: "HDFC Bank Ltd", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "ICICIBANK", exchange: "NSE", isin: "INE090A01021", name: "ICICI Bank Ltd", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "INFY", exchange: "NSE", isin: "INE009A01021", name: "Infosys Ltd", segment: "EQ", sector: "IT", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "BHARTIARTL", exchange: "NSE", isin: "INE397D01024", name: "Bharti Airtel Ltd", segment: "EQ", sector: "Telecom", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "SBIN", exchange: "NSE", isin: "INE062A01020", name: "State Bank of India", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "LT", exchange: "NSE", isin: "INE018A01030", name: "Larsen & Toubro Ltd", segment: "EQ", sector: "Capital Goods", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "ITC", exchange: "NSE", isin: "INE154A01025", name: "ITC Ltd", segment: "EQ", sector: "FMCG", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "HINDUNILVR", exchange: "NSE", isin: "INE030A01027", name: "Hindustan Unilever Ltd", segment: "EQ", sector: "FMCG", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "KOTAKBANK", exchange: "NSE", isin: "INE237A01028", name: "Kotak Mahindra Bank Ltd", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "AXISBANK", exchange: "NSE", isin: "INE238A01034", name: "Axis Bank Ltd", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "BAJFINANCE", exchange: "NSE", isin: "INE296A01024", name: "Bajaj Finance Ltd", segment: "EQ", sector: "Financial Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "MARUTI", exchange: "NSE", isin: "INE585B01010", name: "Maruti Suzuki India Ltd", segment: "EQ", sector: "Automobile", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "SUNPHARMA", exchange: "NSE", isin: "INE044A01036", name: "Sun Pharmaceutical Industries Ltd", segment: "EQ", sector: "Healthcare", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "TITAN", exchange: "NSE", isin: "INE280A01028", name: "Titan Company Ltd", segment: "EQ", sector: "Consumer Durables", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "TATAMOTORS", exchange: "NSE", isin: "INE155A01022", name: "Tata Motors Ltd", segment: "EQ", sector: "Automobile", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "NTPC", exchange: "NSE", isin: "INE733E01010", name: "NTPC Ltd", segment: "EQ", sector: "Power", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "POWERGRID", exchange: "NSE", isin: "INE752E01010", name: "Power Grid Corporation of India Ltd", segment: "EQ", sector: "Power", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "TATASTEEL", exchange: "NSE", isin: "INE081A01020", name: "Tata Steel Ltd", segment: "EQ", sector: "Metals", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "ULTRACEMCO", exchange: "NSE", isin: "INE481G01011", name: "UltraTech Cement Ltd", segment: "EQ", sector: "Construction Materials", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "HCLTECH", exchange: "NSE", isin: "INE860A01027", name: "HCL Technologies Ltd", segment: "EQ", sector: "IT", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "WIPRO", exchange: "NSE", isin: "INE075A01022", name: "Wipro Ltd", segment: "EQ", sector: "IT", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "ONGC", exchange: "NSE", isin: "INE213A01029", name: "Oil & Natural Gas Corporation Ltd", segment: "EQ", sector: "Energy", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "ADANIPORTS", exchange: "NSE", isin: "INE742F01042", name: "Adani Ports and Special Economic Zone Ltd", segment: "EQ", sector: "Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "TRENT", exchange: "NSE", isin: "INE849A01020", name: "Trent Ltd", segment: "EQ", sector: "Consumer Services", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
  { symbol: "BEL", exchange: "NSE", isin: "INE263A01024", name: "Bharat Electronics Ltd", segment: "EQ", sector: "Capital Goods", indexMembership: "NIFTY50", tickSize: 0.05, lotSize: 1 },
];
