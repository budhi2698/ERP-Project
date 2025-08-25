import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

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

@Component({
  selector: 'app-financial-accounts',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './financial-accounts.component.html',
  styleUrls: ['./financial-accounts.component.scss']
})
export class FinancialAccountsComponent implements OnInit {

  // Expose Math to template
  Math = Math;

  // Main navigation
  activeTab: string = 'chart-of-accounts';
  activeReportTab: string = 'trial-balance';

  // Chart of Accounts
  chartOfAccounts: ChartOfAccount[] = [];
  filteredAccounts: ChartOfAccount[] = [];
  accountForm: any = {
    id: '',
    code: '',
    name: '',
    type: 'Asset',
    parentId: '',
    balance: 0,
    isActive: true
  };
  showAccountForm: boolean = false;
  editingAccount: boolean = false;
  searchTerm: string = '';

  // Journal Entries
  journalEntries: JournalEntry[] = [];
  filteredJournalEntries: JournalEntry[] = [];
  journalForm: any = {
    id: '',
    date: new Date().toISOString().split('T')[0],
    reference: '',
    description: '',
    entries: [],
    totalDebit: 0,
    totalCredit: 0
  };
  showJournalForm: boolean = false;
  editingJournal: boolean = false;
  journalSearchTerm: string = '';

  // Journal Entry Line being edited
  entryLineForm: any = {
    accountId: '',
    debit: 0,
    credit: 0,
    description: ''
  };

  // Reports
  trialBalanceData: any[] = [];
  balanceSheetData: any = {
    assets: [],
    liabilities: [],
    equity: [],
    totalAssets: 0,
    totalLiabilities: 0,
    totalEquity: 0
  };
  profitLossData: any = {
    revenue: [],
    expenses: [],
    totalRevenue: 0,
    totalExpenses: 0,
    netIncome: 0
  };

  constructor() { }

  ngOnInit(): void {
    this.loadData();
    this.initializeDefaultAccounts();
  }

  // Data Management
  loadData(): void {
    const accountsData = localStorage.getItem('financial_chart_of_accounts');
    const journalData = localStorage.getItem('financial_journal_entries');

    if (accountsData) {
      this.chartOfAccounts = JSON.parse(accountsData);
    }

    if (journalData) {
      this.journalEntries = JSON.parse(journalData);
    }

    this.filteredAccounts = [...this.chartOfAccounts];
    this.filteredJournalEntries = [...this.journalEntries];
    this.updateReports();
  }

  saveData(): void {
    localStorage.setItem('financial_chart_of_accounts', JSON.stringify(this.chartOfAccounts));
    localStorage.setItem('financial_journal_entries', JSON.stringify(this.journalEntries));
  }

  initializeDefaultAccounts(): void {
    if (this.chartOfAccounts.length === 0) {
      const defaultAccounts: ChartOfAccount[] = [
        // Assets
        { id: '1', code: '1000', name: 'Cash at Bank', type: 'Asset', balance: 0, isActive: true, createdDate: new Date() },
        { id: '2', code: '1100', name: 'Accounts Receivable', type: 'Asset', balance: 0, isActive: true, createdDate: new Date() },
        { id: '3', code: '1200', name: 'Inventory', type: 'Asset', balance: 0, isActive: true, createdDate: new Date() },
        { id: '4', code: '1300', name: 'Office Equipment', type: 'Asset', balance: 0, isActive: true, createdDate: new Date() },

        // Liabilities
        { id: '5', code: '2000', name: 'Accounts Payable', type: 'Liability', balance: 0, isActive: true, createdDate: new Date() },
        { id: '6', code: '2100', name: 'Bank Loan', type: 'Liability', balance: 0, isActive: true, createdDate: new Date() },
        { id: '7', code: '2200', name: 'Tax Payable', type: 'Liability', balance: 0, isActive: true, createdDate: new Date() },

        // Equity
        { id: '8', code: '3000', name: 'Owner\'s Capital', type: 'Equity', balance: 0, isActive: true, createdDate: new Date() },
        { id: '9', code: '3100', name: 'Retained Earnings', type: 'Equity', balance: 0, isActive: true, createdDate: new Date() },

        // Revenue
        { id: '10', code: '4000', name: 'Sales Revenue', type: 'Revenue', balance: 0, isActive: true, createdDate: new Date() },
        { id: '11', code: '4100', name: 'Service Revenue', type: 'Revenue', balance: 0, isActive: true, createdDate: new Date() },

        // Expenses
        { id: '12', code: '5000', name: 'Cost of Goods Sold', type: 'Expense', balance: 0, isActive: true, createdDate: new Date() },
        { id: '13', code: '5100', name: 'Office Rent', type: 'Expense', balance: 0, isActive: true, createdDate: new Date() },
        { id: '14', code: '5200', name: 'Utilities Expense', type: 'Expense', balance: 0, isActive: true, createdDate: new Date() },
        { id: '15', code: '5300', name: 'Salary Expense', type: 'Expense', balance: 0, isActive: true, createdDate: new Date() }
      ];

      this.chartOfAccounts = defaultAccounts;
      this.saveData();
      this.filteredAccounts = [...this.chartOfAccounts];
    }
  }

  // Chart of Accounts Methods
  searchAccounts(): void {
    if (!this.searchTerm) {
      this.filteredAccounts = [...this.chartOfAccounts];
    } else {
      this.filteredAccounts = this.chartOfAccounts.filter(account =>
        account.name.toLowerCase().includes(this.searchTerm.toLowerCase()) ||
        account.code.includes(this.searchTerm) ||
        account.type.toLowerCase().includes(this.searchTerm.toLowerCase())
      );
    }
  }

  openAccountForm(): void {
    this.showAccountForm = true;
    this.editingAccount = false;
    this.resetAccountForm();
  }

  editAccount(account: ChartOfAccount): void {
    this.showAccountForm = true;
    this.editingAccount = true;
    this.accountForm = { ...account };
  }

  saveAccount(): void {
    if (!this.accountForm.code || !this.accountForm.name) {
      alert('Please fill in all required fields');
      return;
    }

    // Check for duplicate code
    const existingAccount = this.chartOfAccounts.find(acc =>
      acc.code === this.accountForm.code && acc.id !== this.accountForm.id
    );

    if (existingAccount) {
      alert('Account code already exists');
      return;
    }

    if (this.editingAccount) {
      const index = this.chartOfAccounts.findIndex(acc => acc.id === this.accountForm.id);
      if (index !== -1) {
        this.chartOfAccounts[index] = { ...this.accountForm };
      }
    } else {
      this.accountForm.id = this.generateId();
      this.accountForm.createdDate = new Date();
      this.chartOfAccounts.push({ ...this.accountForm });
    }

    this.saveData();
    this.filteredAccounts = [...this.chartOfAccounts];
    this.closeAccountForm();
    this.updateReports();
  }

  deleteAccount(accountId: string): void {
    if (confirm('Are you sure you want to delete this account?')) {
      this.chartOfAccounts = this.chartOfAccounts.filter(acc => acc.id !== accountId);
      this.saveData();
      this.filteredAccounts = [...this.chartOfAccounts];
      this.updateReports();
    }
  }

  closeAccountForm(): void {
    this.showAccountForm = false;
    this.resetAccountForm();
  }

  resetAccountForm(): void {
    this.accountForm = {
      id: '',
      code: '',
      name: '',
      type: 'Asset',
      parentId: '',
      balance: 0,
      isActive: true
    };
  }

  // Journal Entry Methods
  searchJournalEntries(): void {
    if (!this.journalSearchTerm) {
      this.filteredJournalEntries = [...this.journalEntries];
    } else {
      this.filteredJournalEntries = this.journalEntries.filter(entry =>
        entry.reference.toLowerCase().includes(this.journalSearchTerm.toLowerCase()) ||
        entry.description.toLowerCase().includes(this.journalSearchTerm.toLowerCase()) ||
        entry.status.toLowerCase().includes(this.journalSearchTerm.toLowerCase())
      );
    }
  }

  openJournalForm(): void {
    this.showJournalForm = true;
    this.editingJournal = false;
    this.resetJournalForm();
  }

  editJournalEntry(journal: JournalEntry): void {
    this.showJournalForm = true;
    this.editingJournal = true;
    this.journalForm = {
      ...journal,
      date: new Date(journal.date).toISOString().split('T')[0],
      entries: [...journal.entries]
    };
  }

  addEntryLine(): void {
    if (!this.entryLineForm.accountId) {
      alert('Please select an account');
      return;
    }

    if (this.entryLineForm.debit === 0 && this.entryLineForm.credit === 0) {
      alert('Please enter either debit or credit amount');
      return;
    }

    if (this.entryLineForm.debit > 0 && this.entryLineForm.credit > 0) {
      alert('Entry cannot have both debit and credit amounts');
      return;
    }

    const account = this.chartOfAccounts.find(acc => acc.id === this.entryLineForm.accountId);
    if (!account) return;

    const newLine: JournalEntryLine = {
      id: this.generateId(),
      accountId: this.entryLineForm.accountId,
      accountCode: account.code,
      accountName: account.name,
      debit: parseFloat(this.entryLineForm.debit) || 0,
      credit: parseFloat(this.entryLineForm.credit) || 0,
      description: this.entryLineForm.description
    };

    this.journalForm.entries.push(newLine);
    this.resetEntryLineForm();
    this.calculateJournalTotals();
  }

  removeEntryLine(index: number): void {
    this.journalForm.entries.splice(index, 1);
    this.calculateJournalTotals();
  }

  calculateJournalTotals(): void {
    this.journalForm.totalDebit = this.journalForm.entries.reduce((sum: number, entry: any) => sum + entry.debit, 0);
    this.journalForm.totalCredit = this.journalForm.entries.reduce((sum: number, entry: any) => sum + entry.credit, 0);
  }

  saveJournalEntry(): void {
    if (!this.journalForm.reference || !this.journalForm.description) {
      alert('Please fill in all required fields');
      return;
    }

    if (this.journalForm.entries.length === 0) {
      alert('Please add at least one entry line');
      return;
    }

    if (Math.abs(this.journalForm.totalDebit - this.journalForm.totalCredit) > 0.01) {
      alert('Total debits must equal total credits');
      return;
    }

    const journalEntry: JournalEntry = {
      id: this.editingJournal ? this.journalForm.id : this.generateId(),
      date: new Date(this.journalForm.date),
      reference: this.journalForm.reference,
      description: this.journalForm.description,
      totalDebit: this.journalForm.totalDebit,
      totalCredit: this.journalForm.totalCredit,
      entries: [...this.journalForm.entries],
      status: 'Draft',
      createdBy: 'Current User',
      createdDate: new Date()
    };

    if (this.editingJournal) {
      const index = this.journalEntries.findIndex(je => je.id === this.journalForm.id);
      if (index !== -1) {
        this.journalEntries[index] = journalEntry;
      }
    } else {
      this.journalEntries.push(journalEntry);
    }

    this.saveData();
    this.filteredJournalEntries = [...this.journalEntries];
    this.closeJournalForm();
    this.updateAccountBalances();
    this.updateReports();
  }

  postJournalEntry(journalId: string): void {
    const journal = this.journalEntries.find(je => je.id === journalId);
    if (journal && journal.status === 'Draft') {
      journal.status = 'Posted';
      this.saveData();
      this.updateAccountBalances();
      this.updateReports();
    }
  }

  deleteJournalEntry(journalId: string): void {
    if (confirm('Are you sure you want to delete this journal entry?')) {
      this.journalEntries = this.journalEntries.filter(je => je.id !== journalId);
      this.saveData();
      this.filteredJournalEntries = [...this.journalEntries];
      this.updateAccountBalances();
      this.updateReports();
    }
  }

  closeJournalForm(): void {
    this.showJournalForm = false;
    this.resetJournalForm();
  }

  resetJournalForm(): void {
    this.journalForm = {
      id: '',
      date: new Date().toISOString().split('T')[0],
      reference: '',
      description: '',
      entries: [],
      totalDebit: 0,
      totalCredit: 0
    };
    this.resetEntryLineForm();
  }

  resetEntryLineForm(): void {
    this.entryLineForm = {
      accountId: '',
      debit: 0,
      credit: 0,
      description: ''
    };
  }

  // Account Balance Updates
  updateAccountBalances(): void {
    // Reset all balances
    this.chartOfAccounts.forEach(account => {
      account.balance = 0;
    });

    // Calculate balances from posted journal entries
    this.journalEntries
      .filter(je => je.status === 'Posted')
      .forEach(journal => {
        journal.entries.forEach(entry => {
          const account = this.chartOfAccounts.find(acc => acc.id === entry.accountId);
          if (account) {
            if (account.type === 'Asset' || account.type === 'Expense') {
              account.balance += entry.debit - entry.credit;
            } else {
              account.balance += entry.credit - entry.debit;
            }
          }
        });
      });

    this.saveData();
  }

  // Reports
  updateReports(): void {
    this.generateTrialBalance();
    this.generateBalanceSheet();
    this.generateProfitLoss();
  }

  generateTrialBalance(): void {
    this.trialBalanceData = this.chartOfAccounts
      .filter(account => account.isActive)
      .map(account => ({
        code: account.code,
        name: account.name,
        debit: account.balance >= 0 ? Math.abs(account.balance) : 0,
        credit: account.balance < 0 ? Math.abs(account.balance) : 0
      }));
  }

  generateBalanceSheet(): void {
    this.balanceSheetData.assets = this.chartOfAccounts
      .filter(acc => acc.type === 'Asset' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    this.balanceSheetData.liabilities = this.chartOfAccounts
      .filter(acc => acc.type === 'Liability' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    this.balanceSheetData.equity = this.chartOfAccounts
      .filter(acc => acc.type === 'Equity' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    this.balanceSheetData.totalAssets = this.balanceSheetData.assets.reduce((sum: number, item: any) => sum + item.amount, 0);
    this.balanceSheetData.totalLiabilities = this.balanceSheetData.liabilities.reduce((sum: number, item: any) => sum + item.amount, 0);
    this.balanceSheetData.totalEquity = this.balanceSheetData.equity.reduce((sum: number, item: any) => sum + item.amount, 0);
  }

  generateProfitLoss(): void {
    this.profitLossData.revenue = this.chartOfAccounts
      .filter(acc => acc.type === 'Revenue' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    this.profitLossData.expenses = this.chartOfAccounts
      .filter(acc => acc.type === 'Expense' && acc.isActive)
      .map(acc => ({ ...acc, amount: Math.abs(acc.balance) }));

    this.profitLossData.totalRevenue = this.profitLossData.revenue.reduce((sum: number, item: any) => sum + item.amount, 0);
    this.profitLossData.totalExpenses = this.profitLossData.expenses.reduce((sum: number, item: any) => sum + item.amount, 0);
    this.profitLossData.netIncome = this.profitLossData.totalRevenue - this.profitLossData.totalExpenses;
  }

  // Report Tab Navigation
  setActiveReportTab(reportTab: string): void {
    this.activeReportTab = reportTab;
  }

  // Utility Methods
  generateId(): string {
    return Date.now().toString() + Math.random().toString(36).substr(2, 9);
  }

  generateReference(): void {
    const today = new Date();
    const dateStr = today.getFullYear().toString() +
                   (today.getMonth() + 1).toString().padStart(2, '0') +
                   today.getDate().toString().padStart(2, '0');
    const sequence = (this.journalEntries.length + 1).toString().padStart(4, '0');
    this.journalForm.reference = `JE${dateStr}${sequence}`;
  }

  formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-BT', {
      style: 'currency',
      currency: 'BTN',
      minimumFractionDigits: 2
    }).format(amount);
  }

  formatDate(date: Date): string {
    return new Date(date).toLocaleDateString('en-BT');
  }

  getCurrentDate(): string {
    return new Date().toLocaleDateString('en-BT');
  }

  // Helper methods for template calculations
  getTotalDebitTrialBalance(): number {
    return this.trialBalanceData.reduce((sum, item) => sum + item.debit, 0);
  }

  getTotalCreditTrialBalance(): number {
    return this.trialBalanceData.reduce((sum, item) => sum + item.credit, 0);
  }

  getAbsoluteValue(value: number): number {
    return Math.abs(value);
  }

  isBalanced(totalDebit: number, totalCredit: number): boolean {
    return Math.abs(totalDebit - totalCredit) < 0.01;
  }

  // Helper method for template to get active accounts
  getActiveAccounts(): ChartOfAccount[] {
    return this.chartOfAccounts.filter(account => account.isActive);
  }

  exportData(): void {
    const data = {
      chartOfAccounts: this.chartOfAccounts,
      journalEntries: this.journalEntries,
      exportDate: new Date(),
      companyInfo: 'Bhutanese Company Financial Data'
    };

    const dataStr = JSON.stringify(data, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `financial_accounts_${new Date().toISOString().split('T')[0]}.json`;
    link.click();

    URL.revokeObjectURL(url);
  }

  importData(event: any): void {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const data = JSON.parse(e.target.result);

        if (data.chartOfAccounts && data.journalEntries) {
          if (confirm('This will replace all existing data. Are you sure?')) {
            this.chartOfAccounts = data.chartOfAccounts;
            this.journalEntries = data.journalEntries;
            this.saveData();
            this.loadData();
            alert('Data imported successfully');
          }
        } else {
          alert('Invalid file format');
        }
      } catch (error) {
        alert('Error reading file');
      }
    };
    reader.readAsText(file);
  }

  // Navigation
  setActiveTab(tab: string): void {
    this.activeTab = tab;
    if (tab === 'reports') {
      this.updateReports();
    }
  }

  // Account Type Colors
  getAccountTypeClass(type: string): string {
    switch (type) {
      case 'Asset': return 'badge-asset';
      case 'Liability': return 'badge-liability';
      case 'Equity': return 'badge-equity';
      case 'Revenue': return 'badge-revenue';
      case 'Expense': return 'badge-expense';
      default: return 'badge-default';
    }
  }

  // Status Colors
  getStatusClass(status: string): string {
    switch (status) {
      case 'Posted': return 'badge-posted';
      case 'Draft': return 'badge-draft';
      case 'Cancelled': return 'badge-cancelled';
      default: return 'badge-default';
    }
  }
}
