// Registers each screen with the router.
import { screens } from './main';
import { loomScreen } from './screens/loom';
import { renderNewRug } from './screens/newRug';
import { renderRugs } from './screens/rugs';
import { renderSettings } from './screens/settings';
import { renderDashboard } from './screens/dashboard';

screens.rugs = (root) => renderRugs(root);
screens.loom = (root, route) => { if (route.screen === 'loom') loomScreen(root, route.id); };
screens.new = (root) => renderNewRug(root);
screens.settings = (root) => renderSettings(root);
screens.dashboard = (root) => renderDashboard(root);
