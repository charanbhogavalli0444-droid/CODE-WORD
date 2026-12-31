import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './contexts/AuthContext';
import { DraftNoteProvider } from './contexts/DraftNoteContext';
import { AdminDoctorsPage } from './pages/admin/AdminDoctorsPage';
import { DoctorAccessRequestPage } from './pages/doctor/DoctorAccessRequestPage';
import { DoctorDashboardPage } from './pages/doctor/DoctorDashboardPage';
import { DoctorHistoryPage } from './pages/doctor/DoctorHistoryPage';
import { DoctorLoginPage } from './pages/doctor/DoctorLoginPage';
import { DoctorPatientNotePage } from './pages/doctor/DoctorPatientNotePage';
import { DoctorProfilePage } from './pages/doctor/DoctorProfilePage';
import { DoctorRetrievePage } from './pages/doctor/DoctorRetrievePage';
import { PatientAuthPage } from './pages/patient/PatientAuthPage';
import { PatientCodewordPage } from './pages/patient/PatientCodewordPage';
import { PatientConsentPage } from './pages/patient/PatientConsentPage';
import { PatientDashboardPage } from './pages/patient/PatientDashboardPage';
import { PatientHistoryPage } from './pages/patient/PatientHistoryPage';
import { PatientMethodPage } from './pages/patient/PatientMethodPage';
import { PatientRecordPage } from './pages/patient/PatientRecordPage';
import { PatientRequestsPage } from './pages/patient/PatientRequestsPage';
import { PatientReviewPage } from './pages/patient/PatientReviewPage';
import { PatientSettingsPage } from './pages/patient/PatientSettingsPage';
import { PatientSuccessPage } from './pages/patient/PatientSuccessPage';
import { PatientWelcomePage } from './pages/patient/PatientWelcomePage';
import { PatientWritePage } from './pages/patient/PatientWritePage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DraftNoteProvider>
          <BrowserRouter>
            <Routes>
              {/* Patient Public & Auth */}
              <Route path="/" element={<PatientWelcomePage />} />
              <Route path="/patient/login" element={<PatientAuthPage mode="login" />} />
              <Route path="/patient/register" element={<PatientAuthPage mode="register" />} />
              <Route path="/patient/settings" element={<PatientSettingsPage />} />

              {/* Patient Protected Routes */}
              <Route
                path="/patient/dashboard"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/create"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientMethodPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/write"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientWritePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/record"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientRecordPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/review"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientReviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/code/:id"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientCodewordPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/requests"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientRequestsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/consent/:id"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientConsentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/success/:id"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientSuccessPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/history"
                element={
                  <ProtectedRoute mode="patient">
                    <PatientHistoryPage />
                  </ProtectedRoute>
                }
              />

              {/* Doctor Portal Routes */}
              <Route path="/doctor/login" element={<DoctorLoginPage />} />
              <Route
                path="/doctor/profile"
                element={
                  <ProtectedRoute mode="doctor_any">
                    <DoctorProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/dashboard"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/retrieve"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorRetrievePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/scan"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorRetrievePage autoOpenScanner />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/access-request/:id"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorAccessRequestPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/patient-note/:id"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorPatientNotePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/history"
                element={
                  <ProtectedRoute mode="doctor_approved">
                    <DoctorHistoryPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin Console */}
              <Route
                path="/admin/doctors"
                element={
                  <ProtectedRoute mode="admin">
                    <AdminDoctorsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </DraftNoteProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
