#pragma once
#include "claw_modular_transport.h"
#include <condition_variable>
#include <chrono>
#include <atomic>
#include <fcntl.h>
#include <unistd.h>
#include <thread>
#include <sys/stat.h>
#include <cstdlib>

namespace claw_modular {
// Explicit experimental path only. No thread or I/O exists when not constructed.
class FileLoader {
    Exchange exchange;
    std::string path,last_attempt;
    const std::string identity=std::to_string(::getpid())+"-"+std::to_string(std::chrono::system_clock::now().time_since_epoch().count());
    std::atomic<bool> live_enabled{true}; // Backward-compatible when the companion state file is absent.
    std::atomic<bool> advanced_selected{false},advanced_lease{false};
    std::mutex mutex;
    std::condition_variable wake;
    bool stopped=false;
    std::thread worker;
    void run(){
        std::unique_lock<std::mutex> lock(mutex);
        while(!stopped){
            lock.unlock();
            try {
                struct Descriptor { int fd; ~Descriptor(){if(fd>=0)::close(fd);} };
                // This state file is written atomically by the Decky backend.
                // Always read it on the worker, never synchronously on a render frame.
                Descriptor state{::open((path+".enabled").c_str(),O_RDONLY|O_CLOEXEC|O_NONBLOCK)};
                if(state.fd>=0){
                    struct stat status{};
                    if(!::fstat(state.fd,&status)&&S_ISREG(status.st_mode)&&status.st_size>0&&status.st_size<=4){
                        char flag[4]={};
                        const auto n=::read(state.fd,flag,sizeof(flag));
                        if(n>0&&(flag[0]=='0'||flag[0]=='1'))live_enabled.store(flag[0]=='1',std::memory_order_release);
                    }
                }
                auto small_flag=[&](const std::string& suffix,bool lease){
                    Descriptor fd{::open((path+suffix).c_str(),O_RDONLY|O_CLOEXEC|O_NONBLOCK)};
                    struct stat info{};
                    if(fd.fd<0||::fstat(fd.fd,&info)||!S_ISREG(info.st_mode)||info.st_size<=0||info.st_size>80)return false;
                    char flag[81]={};if(::read(fd.fd,flag,80)<=0)return false;
                    if(!lease)return flag[0]=='1';
                    const auto now=std::chrono::system_clock::now();
                    const auto stamp=std::chrono::system_clock::from_time_t(info.st_mtime);
                    const auto age=now-stamp;
                    return age>=std::chrono::seconds(0)&&age<std::chrono::seconds(3)&&std::string(flag)==identity+"\n";
                };
                const bool advanced=small_flag(".advanced",false);
                advanced_selected.store(advanced,std::memory_order_release);
                advanced_lease.store(advanced&&small_flag(".lease",true),std::memory_order_release);
                Descriptor file{::open(path.c_str(),O_RDONLY|O_CLOEXEC|O_NONBLOCK)};
                struct stat info{};
                if(file.fd>=0&&!::fstat(file.fd,&info)&&S_ISREG(info.st_mode)&&info.st_size>=0&&info.st_size<=1024*1024){
                    std::string bytes;bytes.reserve(static_cast<size_t>(info.st_size));
                    char buffer[4096];bool valid=true;
                    while(bytes.size()<=1024*1024){
                        const auto count=::read(file.fd,buffer,sizeof(buffer));
                        if(count==0)break;
                        if(count<0){valid=false;break;}
                        bytes.append(buffer,static_cast<size_t>(count));
                    }
                    if(valid&&bytes.size()<=1024*1024&&bytes!=last_attempt){
                        last_attempt=bytes;
                        exchange.publish(bytes);
                    }
                }
            }catch(const std::exception&){ /* Keep last valid pending/active document. */ }
            lock.lock();
            wake.wait_for(lock,std::chrono::milliseconds(250),[&]{return stopped;});
        }
    }
public:
    explicit FileLoader(std::string filename):path(std::move(filename)),worker([this]{run();}){}
    FileLoader(const FileLoader&)=delete;
    FileLoader& operator=(const FileLoader&)=delete;
    ~FileLoader(){
        {std::lock_guard<std::mutex> lock(mutex);stopped=true;}
        wake.notify_all();if(worker.joinable())worker.join();
    }
    std::shared_ptr<const Document> take(){return exchange.take();}
    const std::string& lease_key() const{return identity;}
    bool advanced() const{return advanced_selected.load(std::memory_order_acquire);}
    bool leased() const{return advanced_lease.load(std::memory_order_acquire);}
    bool enabled() const{return live_enabled.load(std::memory_order_acquire);}
};
} // namespace claw_modular
