from django.shortcuts import render

# function for error 400

def error_400(request, exception):
    response = render(request, "errors/400.html", status=400)
    return response



# function for error 403

def error_403(request, exception):
    response = render(request, "errors/403.html", status=403)
    return response



# function for error 404

def error_404(request, exception):
    response = render(request, "errors/404.html", status=404)
    return response



# function for error 500

def error_500(request):
    response = render(request, "errors/500.html")
    return response