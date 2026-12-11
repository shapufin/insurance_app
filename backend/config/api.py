from ninja import NinjaAPI

from apps.accounts.api import router as accounts_router
from apps.ai.api import router as ai_router
from apps.audit.api import router as audit_router
from apps.comms.api import router as comms_router
from apps.core.api import router as core_router
from apps.forms.api import router as forms_router
from apps.submissions.api import router as submissions_router

api = NinjaAPI(title="App API", version="0.1.0")
api.add_router("", core_router)
api.add_router("", accounts_router)
api.add_router("", forms_router)
api.add_router("", submissions_router)
api.add_router("", audit_router)
api.add_router("", comms_router)
api.add_router("", ai_router)
