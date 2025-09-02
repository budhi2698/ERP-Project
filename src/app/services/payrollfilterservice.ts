// Add these methods to your existing FilterService

import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface FilterState {
  branchId: string;
  departmentId: string;
  year: string;
  month: string;
  searchTerm: string;
  payrolls: any[];
  filteredPayrolls: any[];
}

@Injectable({
  providedIn: 'root'
})
export class FilterService {
  private filtersSubject = new BehaviorSubject<FilterState>({
    branchId: '',
    departmentId: '',
    year: '',
    month: '',
    searchTerm: '',
    payrolls: [],
    filteredPayrolls: []
  });

  currentFilters = this.filtersSubject.asObservable();

  updateFilters(filters: Partial<FilterState>): void {
    const currentState = this.filtersSubject.value;
    const newState = { ...currentState, ...filters };
    this.filtersSubject.next(newState);
  }

  // Add this method to get current filter state immediately
  getCurrentFilters(): FilterState {
    return this.filtersSubject.value;
  }

  // Add this method to reset filters
  resetFilters(): void {
    this.filtersSubject.next({
      branchId: '',
      departmentId: '',
      year: '',
      month: '',
      searchTerm: '',
      payrolls: [],
      filteredPayrolls: []
    });
  }
}