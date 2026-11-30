import { PortalSignOut, usePortalSession } from './PortalSession.jsx'
import Workspace from './workspace/Workspace.jsx'

export default function App() {
  return <Workspace session={usePortalSession()} signOut={<PortalSignOut />} />
}
