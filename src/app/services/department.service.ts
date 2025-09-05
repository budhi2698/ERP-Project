import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Organization {
  orgId: string;
  orgName: string;
  orgCode: string;
  countryName: string | null;
  dzongkhag: string | null;
  thromde: string | null;
  parentOrgId: string | null;
  parentOrgName: string | null;
  orgLevel: number | null;
  childOrganizationsCount: number;
  createdDate: string | null;
}

export interface Branch {
  branchId: string;
  branchName: string;
  branchCode: string;
  dzongkhag: string | null;
  thromde: string | null;
  operationalStatus: boolean | null;
  organizationName: string | null;
}

export interface Department {
  dept_id: string;
  org_id?: string; // Add org_id directly
  branch_id?: string; // Add branch_id directly
  org_name?: string;
  branch_name?: string;
  dept_name: string;
  dept_code: string | null;
  parent_department: Department | null;
  sub_departments: Department[];
  dept_head_id: string | null;
  budget_allocation: number | null;
  approval_hierarchy: string | null;
  reporting_structure: string | null;
  organization?: Organization; // Make optional if not always present, otherwise required
  branch?: Branch; // Make optional if not always present, otherwise required
  created_date: string;
  modified_date: string | null;
  status?: boolean; // Add status property
}

export interface DepartmentListResponse {
  success: boolean;
  message: string;
  data: Department[];
  timestamp: string;
}

export interface DepartmentResponse {
  success: boolean;
  message: string;
  data: Department;
  timestamp: string;
}

export type ApiResponse = DepartmentListResponse | DepartmentResponse;

export interface EmployeeFullDetailItem {
  employee: EmployeeListItem;
  contacts: any[];
  addresses: any[];
  qualifications: any[];
  bankDetails: any[];
  history: any[];
}

export interface EmployeeListItem {
  empId: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
}

export interface EmployeeListResponse {
  success: boolean;
  message: string;
  data: { employee: EmployeeListItem }[]; // API returns an array of objects with an 'employee' key
  timestamp: string;
}

@Injectable({
  providedIn: 'root'
})
export class DepartmentService {
  private apiUrl = `${environment.apiUrl}/api/v1/departments`;

  constructor(private http: HttpClient) { }

  getDepartments(): Observable<DepartmentListResponse> {
    return this.http.get<DepartmentListResponse>(this.apiUrl);
  }

  createDepartment(departmentData: any): Observable<DepartmentResponse> {
    return this.http.post<DepartmentResponse>(this.apiUrl, departmentData);
  }

  // Organization related methods
  getOrganizations(): Observable<Organization[]> {
    return this.http.get<Organization[]>(`${environment.apiUrl}/api/v1/organizations`);
  }

  getOrganizationById(orgId: string): Observable<any> {
    return this.http.get<any>(`${environment.apiUrl}/api/v1/organizations/${orgId}`);
  }

  // Branch related methods
  getBranches(): Observable<Branch[]> {
    return this.http.get<Branch[]>(`${environment.apiUrl}/api/v1/branches`);
  }

  // Get department by ID
  getDepartmentById(deptId: string): Observable<DepartmentResponse> {
    return this.http.get<DepartmentResponse>(`${this.apiUrl}/${deptId}`);
  }

  // Update department
  updateDepartment(deptId: string, departmentData: any): Observable<DepartmentResponse> {
    return this.http.put<DepartmentResponse>(`${this.apiUrl}/${deptId}`, departmentData);
  }
  // department.service.ts
getDepartmentsByHead(deptHeadId: string): Observable<DepartmentListResponse> {
  return this.http.get<DepartmentListResponse>(`${this.apiUrl}/head/${deptHeadId}`);
}

// Employee related methods
getEmployees(): Observable<EmployeeFullDetailItem[]> {
  return this.http.get<EmployeeFullDetailItem[]>(`${environment.apiUrl}/api/v1/employees`);
}
}
