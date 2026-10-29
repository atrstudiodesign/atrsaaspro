import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { http } from '@/lib/api';

export default function useLeadHunterAccess() {
  const { user } = useAuth();
  const [access, setAccess] = useState({ allowed: false, loading: true, error: '', identity: '' });
  const identity = `${user?.id || ''}:${user?.tenant_id || ''}:${Boolean(user?.is_super_admin)}`;
  useEffect(() => {
    let active = true;
    if (!user?.is_super_admin || user?.role === 'client') {
      setAccess({ allowed: false, loading: false, error: '', identity });
      return () => { active = false; };
    }
    setAccess({ allowed: false, loading: true, error: '' });
    http.get('/hunter/access').then(() => {
      if (active) setAccess({ allowed: true, loading: false, error: '', identity });
    }).catch(error => {
      if (active) setAccess({ allowed: false, loading: false, error: error.response?.data?.error || 'Não foi possível verificar o acesso.', identity });
    });
    return () => { active = false; };
    // Only revalidate on authenticated identity, role or active-company changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [identity, user?.role]);
  return access.identity === identity ? access : { allowed: false, loading: true, error: '' };
}
