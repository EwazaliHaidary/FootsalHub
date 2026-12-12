from .models import ManagementAudit


def audit(venue, actor, action, target, details=None):
    ManagementAudit.objects.create(venue=venue, actor=actor, action=action, target_type=type(target).__name__.lower(), target_id=target.pk, details=details or {})
