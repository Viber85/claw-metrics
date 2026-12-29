// SPDX-License-Identifier: GPL-3.0-only
#pragma once
#include <chrono>
#include <cmath>
#include <cstdio>
#include <string>
#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>
#include <vector>
namespace claw_modular {
// One local nonblocking datagram per quarter second, not one per frame.
// The socket is owned by the Decky backend, and the original HUD is the
// fallback until the backend receives an explicit live frontend lease.
class AdvancedSender {
    int fd=-1;
    std::chrono::steady_clock::time_point next{}, last{};
public:
    ~AdvancedSender(){ if(fd>=0)::close(fd); }
    bool ready() {
        auto now=std::chrono::steady_clock::now();
        if(now<next)return false;
        next=now+std::chrono::milliseconds(250);
        return true;
    }
    bool recent() const {
        return std::chrono::steady_clock::now()-last<std::chrono::seconds(2);
    }
    static void field(std::string& out,const std::string& key,std::string value) {
        if(value.size()>160)value.resize(160);
        for(char& c:value)if(c=='\r'||c=='\n'||c=='\t'||c=='\0')c=' ';
        out+=key+'\t'+value+'\n';
    }
    static void points(std::string& out,const std::string& key,const std::vector<float>& data) {
        std::string values;
        const size_t start=data.size()>120?data.size()-120:0;
        for(size_t i=start;i<data.size();++i) if(std::isfinite(data[i])&&data[i]>=0&&data[i]<=1000000) {
            char value[32];std::snprintf(value,sizeof(value),"%.3f",data[i]);
            if(!values.empty())values+=',';
            values+=value;
        }
        out+=key+'\t'+values+'\n';
    }
    void send(const std::string& filename,const std::string& data) {
        if(data.size()>12000)return;
        sockaddr_un dest{};dest.sun_family=AF_UNIX;
        if(filename.size()>=sizeof(dest.sun_path))return;
        filename.copy(dest.sun_path,filename.size());
        if(fd<0)fd=::socket(AF_UNIX,SOCK_DGRAM|SOCK_NONBLOCK|SOCK_CLOEXEC,0);
        if(fd<0)return;
        if(::sendto(fd,data.data(),data.size(),MSG_DONTWAIT|MSG_NOSIGNAL,
                reinterpret_cast<sockaddr*>(&dest),sizeof(dest))==static_cast<ssize_t>(data.size()))
            last=std::chrono::steady_clock::now();
    }
};
}
