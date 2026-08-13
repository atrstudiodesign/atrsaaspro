import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import AppLayout from "@/components/AppLayout";
import AppErrorBoundary from "@/components/AppErrorBoundary";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import ForgotPassword from "@/pages/ForgotPassword";
import ResetPassword from "@/pages/ResetPassword";
import Dashboard from "@/pages/Dashboard";
import CRM from "@/pages/CRM";
import Propostas from "@/pages/Propostas";
import Clientes from "@/pages/Clientes";
import Servicos from "@/pages/Servicos";
import Projetos from "@/pages/Projetos";
import Producao from "@/pages/Producao";
import Tarefas from "@/pages/Tarefas";
import Financeiro from "@/pages/Financeiro";
import Estoque from "@/pages/Estoque";
import Automacao from "@/pages/Automacao";
import Atendimento from "@/pages/Atendimento";
import Compras from "@/pages/Compras";
import Locacao from "@/pages/Locacao";
import WhatsApp from "@/pages/WhatsApp";
import Planos from "@/pages/Planos";
import PortalCliente from "@/pages/PortalCliente";
import Documentos from "@/pages/Documentos";
import Equipe from "@/pages/Equipe";
import Configuracoes from "@/pages/Configuracoes";
import SuperAdmin from "@/pages/SuperAdmin";

function Protected({ children }) {
  const { user } = useAuth();
  if (user === null) return <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">Carregando…</div>;
  if (user === false) return <Navigate to="/login" replace />;
  return children;
}

function ModuleAccess({ permission, allowClient = false, children }) {
  const { user } = useAuth();
  if (!user || user === true) return null;
  if (user.role === "client") return allowClient ? children : <Navigate to="/app/portal-cliente" replace />;
  if (user.is_super_admin || !permission || user.effective_permissions?.[permission] === true) return children;
  return <Navigate to="/app" replace />;
}

function SuperAdminOnly({ children }) {
  const { user } = useAuth();
  return user?.is_super_admin ? children : <Navigate to="/app" replace />;
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppErrorBoundary>
          <div className="App">
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<Landing />} />
                <Route path="/login" element={<Login />} />
                <Route path="/registrar" element={<Register />} />
                <Route path="/esqueci-senha" element={<ForgotPassword />} />
                <Route path="/redefinir-senha" element={<ResetPassword />} />
                <Route path="/app" element={<Protected><AppLayout /></Protected>}>
                  <Route index element={<Dashboard />} />
                  <Route path="crm" element={<ModuleAccess permission="crm.read"><CRM /></ModuleAccess>} />
                  <Route path="propostas" element={<ModuleAccess permission="crm.read"><Propostas /></ModuleAccess>} />
                  <Route path="clientes" element={<ModuleAccess permission="clients.read"><Clientes /></ModuleAccess>} />
                  <Route path="servicos" element={<ModuleAccess permission="services.read"><Servicos /></ModuleAccess>} />
                  <Route path="projetos" element={<ModuleAccess permission="projects.read"><Projetos /></ModuleAccess>} />
                  <Route path="producao" element={<ModuleAccess permission="tasks.read"><Producao /></ModuleAccess>} />
                  <Route path="tarefas" element={<ModuleAccess permission="tasks.read"><Tarefas /></ModuleAccess>} />
                  <Route path="financeiro" element={<ModuleAccess permission="finance.read"><Financeiro /></ModuleAccess>} />
                  <Route path="estoque" element={<ModuleAccess permission="inventory.read"><Estoque /></ModuleAccess>} />
                  <Route path="atendimento" element={<ModuleAccess permission="support.read"><Atendimento /></ModuleAccess>} />
                  <Route path="compras" element={<ModuleAccess permission="purchases.read"><Compras /></ModuleAccess>} />
                  <Route path="locacao" element={<ModuleAccess permission="rentals.read"><Locacao /></ModuleAccess>} />
                  <Route path="whatsapp" element={<ModuleAccess permission="whatsapp.read"><WhatsApp /></ModuleAccess>} />
                  <Route path="automacao" element={<ModuleAccess permission="automation.read"><Automacao /></ModuleAccess>} />
                  <Route path="documentos" element={<ModuleAccess><Documentos /></ModuleAccess>} />
                  <Route path="planos" element={<ModuleAccess permission="billing.read"><Planos /></ModuleAccess>} />
                  <Route path="equipe" element={<ModuleAccess><Equipe /></ModuleAccess>} />
                  <Route path="portal-cliente" element={<ModuleAccess allowClient><PortalCliente /></ModuleAccess>} />
                  <Route path="configuracoes" element={<Configuracoes />} />
                  <Route path="super-admin" element={<SuperAdminOnly><SuperAdmin /></SuperAdminOnly>} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            <Toaster position="top-right" richColors />
          </div>
        </AppErrorBoundary>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
