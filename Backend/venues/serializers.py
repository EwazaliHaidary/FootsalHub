from rest_framework import serializers
from rest_framework.validators import ValidationError
from .models import (
    Venue, VenueMembership,  Court
)
import re
from django.utils import timezone
from datetime import timedelta

# Venues Serializer 
class VenueSerializer(serializers.ModelSerializer):
    # اعتبار سنجی شماره تماس
    def validate_phone_number(self, value):
        if not value:
            raise ValidationError("شماره تماس حتمی میباشد.")
        return value
    # اعتبار سنجی ایمیل
    def validate_email(self, value):
        pattern = r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"
        if not re.match(pattern, value):
            raise ValidationError("ایمیل وارد شده معتبر نمیباشد.")
        return  value 
    
# اعتبار سنجی تصویر
    def validate_image(self, value):
        if value:
           if value.size > 2 * 1024 * 1024:
               raise ValidationError("حجم تصویر نباید بیشتر از ۲ مگابایت باشد.")
               if not value.name.lower().endswith(('.jpg', '.jpeg', '.png')):
                   raise ValidationError("فرمت تصویر باید jpg، jpeg یا png باشد.")  
        return value

    days_ago  = serializers.SerializerMethodField(read_only=True)
    class Meta:
        model = Venue
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")

    def get_days_ago(self, obj):
        now = timezone.now()
        created_at = obj.created_at
        days_ago = (now - created_at).days
        return days_ago


# Venue Membership Serializer 
class MembershipSerializer(serializers.ModelSerializer):
    class Meta:
        model = VenueMembership
        fields = "__all__"
        read_only_fields = ("id", "created_at", "updated_at")