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
import Dashboard from "@/pages/Dashboard";
import CRM from "@/pages/CRM";
import Clientes from "@/pages/Clientes";
import Servicos from "@/pages/Servicos";
import Projetos from "@/pages/Projetos";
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
import Configuracoes from "@/pages/Configuracoes";
import SuperAdmin from "@/pages/SuperAdmin";

function Protected({ children }) {
  const { user } = useAuth();
  if (user === null) return <div className="flex h-screen items-center justify-center text-sm text-muted-foreground">Carregando…</div>;
  if (user === false) return <Navigate to="/login" replace />;
  return children;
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
                <Route path="/app" element={<Protected><AppLayout /></Protected>}>
                  <Route index element={<Dashboard />} />
                  <Route path="crm" element={<CRM />} />
                  <Route path="clientes" element={<Clientes />} />
                  <Route path="servicos" element={<Servicos />} />
                  <Route path="projetos" element={<Projetos />} />
                  <Route path="tarefas" element={<Tarefas />} />
                  <Route path="financeiro" element={<Financeiro />} />
                  <Route path="estoque" element={<Estoque />} />
                  <Route path="atendimento" element={<Atendimento />} />
                  <Route path="compras" element={<Compras />} />
                  <Route path="locacao" element={<Locacao />} />
                  <Route path="whatsapp" element={<WhatsApp />} />
                  <Route path="automacao" element={<Automacao />} />
                  <Route path="planos" element={<Planos />} />
                  <Route path="portal-cliente" element={<PortalCliente />} />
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
