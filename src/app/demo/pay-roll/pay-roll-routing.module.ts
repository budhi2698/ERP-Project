import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { PayRollComponent } from './pay-roll.component';
import { PaymentLetterComponent } from './payment-letter/payment-letter.component';
import { GISComponent } from './gis/gis.component';
import { DepartmentPfComponent } from './department-pf/department-pf.component';

const routes: Routes = [
  {
    path: '',
    component: PayRollComponent,
    children: [
      { 
        path: '', 
        redirectTo: 'payroll', 
        pathMatch: 'full' 
      },
      { 
        path: 'payroll', 
        component: PayRollComponent 
      },
      { 
        path: 'payment-letter', 
        loadComponent: () => import('./payment-letter/payment-letter.component').then(m => m.PaymentLetterComponent),
        data: { title: 'Payment Letter' } 
      },
      { 
        path: 'gis', 
        loadComponent: () => import('./gis/gis.component').then(m => m.GISComponent),
        data: { title: 'GIS' } 
      },
      { 
        path: 'department-pf', 
        loadComponent: () => import('./department-pf/department-pf.component').then(m => m.DepartmentPfComponent),
        data: { title: 'Department PF' } 
      },
      { 
        path: 'loan', 
        loadComponent: () => import('./loan-repay/loan-repay.component').then(m => m.LoanRepayComponent),
        data: { title: 'Loan Repayment' } 
      },
      { 
        path: '**', 
        redirectTo: 'payroll' 
      }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class PayRollRoutingModule { }
