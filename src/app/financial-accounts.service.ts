import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface ChartOfAccount {
  id: string;
  code: string;
  name: string;
  type: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'Expense';
  parentId?: string;
  balance: number;
  isActive: boolean;
  createdDate: Date;
}

export interface JournalEntry {
  id: string;
  date: Date;
  reference: string;
  description: string;
  totalDebit: number;
  totalCredit: number;
  entries: JournalEntryLine[];
  status: 'Draft' | 'Posted' | 'Cancelled';
  createdBy: string;
  createdDate: Date;
}

export interface JournalEntryLine {
  id: string;
  accountId: string;
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
  description: string;
}

@Injectable({
  providedIn: 'root'
})
export class FinancialAccountsService {
  private readonly STORAGE_KEYS = {
    ACCOUNTS: 'financial_chart_of_accounts',
    JOURNAL_ENTRIES: 'financial_journal_entries',
    SETTINGS: 'financial_settings'
  };

  private accountsSubject = new BehaviorSubject<ChartOfAccount[]>([]);
  private journalEntriesSubject = new BehaviorSubject<JournalEntry[]>([]);

  public accounts$ = this.accountsSubject.asObservable();
  public journalEntries$ = this.journalEntriesSubject.asObservable();

  constructor() {
    this.loadInitialData();
  }

  private loadInitialData(): void {
    const accounts = this.getStoredAccounts();
    const journalEntries = this.getStoredJournalEntries();

    this.accountsSubject.next(accounts);
    this.journalEntriesSubject.next(journalEntries);
  }

  // Chart of Accounts Methods
  getStoredAccounts(): ChartOfAccount[] {
    const data = localStorage.getItem(this.STORAGE_KEYS.ACCOUNTS);
    return data ? JSON.parse(data) : [];
  }

  saveAccounts(accounts: ChartOfAccount[]): void {
    localStorage.setItem(this.STORAGE_KEYS.ACCOUNTS, JSON.stringify(accounts));
    this.accountsSubject.next(accounts);
  }

  addAccount(account: ChartOfAccount): void {
    const accounts = this.getStoredAccounts();
    accounts.push(account);
    this.saveAccounts(accounts);
  }

  updateAccount(updatedAccount: ChartOfAccount): void {
    const accounts = this.getStoredAccounts();
    const index = accounts.findIndex(acc => acc.id === updatedAccount.id);
    if (index !== -1) {
      accounts[index] = updatedAccount;
      this.saveAccounts(accounts);
    }
  }

  deleteAccount(accountId: string): void {
    const accounts = this.getStoredAccounts();
    const filteredAccounts = accounts.filter(acc => acc.id !== accountId);
    this.saveAccounts(filteredAccounts);
  }

  getAccountById(accountId: string): ChartOfAccount | undefined {
    const accounts = this.getStoredAccounts();
    return accounts.find(acc => acc.id === accountId);
  }

  getAccountsByType(type: string): ChartOfAccount[] {
    const accounts = this.getStoredAccounts();
    return accounts.filter(acc => acc.type === type && acc.isActive);
  }

  // Journal Entries Methods
  getStoredJournalEntries(): JournalEntry[] {
    const data = localStorage.getItem(this.STORAGE_KEYS.JOURNAL_ENTRIES);
    return data ? JSON.parse(data) : [];
  }

  saveJournalEntries(journalEntries: JournalEntry[]): void {
    localStorage.setItem(this.STORAGE_KEYS.JOURNAL_ENTRIES, JSON.stringify(journalEntries));
    this.journalEntriesSubject.next(journalEntries);
  }

  addJournalEntry(journalEntry: JournalEntry): void {
    const journalEntries = this.getStoredJournalEntries();
    journalEntries.push(journalEntry);
    this.saveJournalEntries(journalEntries);
  }

  updateJournalEntry(updatedJournalEntry: JournalEntry): void {
    const journalEntries = this.getStoredJournalEntries();
    const index = journalEntries.findIndex(je => je.id === updatedJournalEntry.id);
    if (index !== -1) {
      journalEntries[index] = updatedJournalEntry;
      this.saveJournalEntries(journalEntries);
    }
  }

  deleteJournalEntry(journalEntryId: string): void {
    const journalEntries = this.getStoredJournalEntries();
    const filteredEntries = journalEntries.filter(je => je.id !== journalEntryId);
    this.saveJournalEntries(filteredEntries);
  }

  getJournalEntryById(journalEntryId: string): JournalEntry | undefined {
    const journalEntries = this.getStoredJournalEntries();
    return journalEntries.find(je => je.id === journalEntryId);
  }

  getPostedJournalEntries(): JournalEntry[] {
    const journalEntries = this.getStoredJournalEntries();
    return journalEntries.filter(je => je.status === 'Posted');
  }

  // Utility Methods
  generateId(): string {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9);
  }

  generateReference(prefix: string = 'JE'): string {
    const today = new Date();
    const dateStr = today.getFullYear().toString() +
                   (today.getMonth() + 1).toString().padStart(2, '0') +
                   today.getDate().toString().padStart(2, '0');
    const journalEntries = this.getStoredJournalEntries();
    const sequence = (journalEntries.length + 1).toString().padStart(4, '0');
    return `${prefix}${dateStr}${sequence}`;
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-BT', {
      style: 'currency',
      currency: 'BTN',
      minimumFractionDigits: 2
    }).format(amount);
  }

  // Balance Calculation Methods
  calculateAccountBalance(accountId: string): number {
    const account = this.getAccountById(accountId);
    if (!account) return 0;

    const postedEntries = this.getPostedJournalEntries();
    let balance = 0;

    postedEntries.forEach(journal => {
      journal.entries.forEach((entry: JournalEntryLine) => {
        if (entry.accountId === accountId) {
          if (account.type === 'Asset' || account.type === 'Expense') {
            balance += entry.debit - entry.credit;
          } else {
            balance += entry.credit - entry.debit;
          }
        }
      });
    });

    return balance;
  }

  updateAllAccountBalances(): void {
    const accounts = this.getStoredAccounts();
    accounts.forEach(account => {
      account.balance = this.calculateAccountBalance(account.id);
    });
    this.saveAccounts(accounts);
  }

  // Report Generation Methods
  generateTrialBalance(): any[] {
    const accounts = this.getStoredAccounts();
    return accounts
      .filter(account => account.isActive)
      .map(account => ({
        code: account.code,
        name: account.name,
        debit: account.balance >= 0 ? Math.abs(account.balance) : 0,
        credit: account.balance < 0 ? Math.abs(account.balance) : 0
      }));
  }

  generateBalanceSheet(): any {
    const accounts = this.getStoredAccounts();

    const assets = accounts
      .filter(acc => acc.type === 'Asset' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    const liabilities = accounts
      .filter(acc => acc.type === 'Liability' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    const equity = accounts
      .filter(acc => acc.type === 'Equity' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    return {
      assets,
      liabilities,
      equity,
      totalAssets: assets.reduce((sum, item) => sum + item.amount, 0),
      totalLiabilities: liabilities.reduce((sum, item) => sum + item.amount, 0),
      totalEquity: equity.reduce((sum, item) => sum + item.amount, 0)
    };
  }

  generateProfitLoss(): any {
    const accounts = this.getStoredAccounts();

    const revenue = accounts
      .filter(acc => acc.type === 'Revenue' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    const expenses = accounts
      .filter(acc => acc.type === 'Expense' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    const totalRevenue = revenue.reduce((sum, item) => sum + item.amount, 0);
    const totalExpenses = expenses.reduce((sum, item) => sum + item.amount, 0);

    return {
      revenue,
      expenses,
      totalRevenue,
      totalExpenses,
      netIncome: totalRevenue - totalExpenses
    };
  }

  // Data Export/Import Methods
  exportData(): any {
    return {
      chartOfAccounts: this.getStoredAccounts(),
      journalEntries: this.getStoredJournalEntries(),
      exportDate: new Date(),
      companyInfo: 'Bhutanese Company Financial Data',
      version: '1.0'
    };
  }

  importData(data: any): boolean {
    try {
      if (data.chartOfAccounts && data.journalEntries) {
        localStorage.setItem(this.STORAGE_KEYS.ACCOUNTS, JSON.stringify(data.chartOfAccounts));
        localStorage.setItem(this.STORAGE_KEYS.JOURNAL_ENTRIES, JSON.stringify(data.journalEntries));
        this.loadInitialData();
        return true;
      }
      return false;
    } catch (error) {
      console.error('Error importing data:', error);
      return false;
    }
  }

  clearAllData(): void {
    localStorage.removeItem(this.STORAGE_KEYS.ACCOUNTS);
    localStorage.removeItem(this.STORAGE_KEYS.JOURNAL_ENTRIES);
    localStorage.removeItem(this.STORAGE_KEYS.SETTINGS);
    this.loadInitialData();
  }

  // Validation Methods
  validateJournalEntry(journalEntry: any): string[] {
    const errors: string[] = [];

    if (!journalEntry.reference) {
      errors.push('Reference is required');
    }

    if (!journalEntry.description) {
      errors.push('Description is required');
    }

    if (!journalEntry.entries || journalEntry.entries.length === 0) {
      errors.push('At least one entry line is required');
    }

    const totalDebit = journalEntry.entries.reduce((sum: number, entry: any) => sum + (entry.debit || 0), 0);
    const totalCredit = journalEntry.entries.reduce((sum: number, entry: any) => sum + (entry.credit || 0), 0);

    if (Math.abs(totalDebit - totalCredit) > 0.01) {
      errors.push('Total debits must equal total credits');
    }

    return errors;
  }

  validateAccount(account: any): string[] {
    const errors: string[] = [];

    if (!account.code) {
      errors.push('Account code is required');
    }

    if (!account.name) {
      errors.push('Account name is required');
    }

    if (!account.type) {
      errors.push('Account type is required');
    }

    // Check for duplicate code
    const existingAccounts = this.getStoredAccounts();
    const duplicateCode = existingAccounts.find(acc =>
      acc.code === account.code && acc.id !== account.id
    );

    if (duplicateCode) {
      errors.push('Account code already exists');
    }

    return errors;
  }
}
